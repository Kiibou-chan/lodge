import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isBuildThread } from "../../shared/building.ts";
import type { PlanStep } from "../../shared/planSteps.ts";
import type { Ran } from "../../shared/sessions.ts";
import { talkRules } from "../talk/rules.ts";
import { readStream, type Said, STREAM_ARGUMENTS } from "./stream.ts";
import { credentials, toolsForTurn } from "./turnCredential.ts";
import type { ChatEvent } from "./types.ts";

const INSTRUCTIONS = new URL("../../SESSION-CHAT.md", import.meta.url);
// What the session of a plan's own chat reads after them.
const PLANNING = new URL("../../SESSION-PLAN.md", import.meta.url);
export const CHAT_MODEL = "sonnet";
// The instructions name the prototype's usual address; a run on another port calls its own.
const PORT = process.env["PORT"] ?? "4600";
const ORIGIN = `http://localhost:${PORT}`;
const TOOL_SERVER = new URL("./toolServer.ts", import.meta.url).pathname;
// What the coordinator of a plan's build reads in place of both.
const BUILDING = new URL("../../BUILD-CHAT.md", import.meta.url);
export const instructionsFor = async (thread: string | null) =>
  isBuildThread(thread)
    ? await Bun.file(BUILDING).text()
    : (await Bun.file(INSTRUCTIONS).text()) +
      (thread === null ? "" : (await Bun.file(PLANNING).text()) + (await talkRules()));
// The one tool server a turn's command line starts, and the project its calls are about.
const toolServers = (
  project: string,
  thread: string | null,
  files: boolean,
  list: boolean,
  secret: string,
) =>
  JSON.stringify({
    mcpServers: {
      lodge: {
        command: process.execPath,
        args: [TOOL_SERVER],
        env: {
          LODGE_ORIGIN: ORIGIN,
          LODGE_TURN_CREDENTIAL: secret,
          LODGE_PROJECT: project,
          LODGE_THREAD: thread ?? "",
          LODGE_FILES: files ? "1" : "0",
          LODGE_LIST: list ? "1" : "0",
        },
      },
    },
  });

// The built-in tools a session has beside the chat's own: it looks things up on the web.
export const BUILT_IN = ["WebSearch", "WebFetch"];

export interface Turn {
  readonly conversation: string;
  // Which text of the instructions the turn runs under.
  readonly rules: string;
  // What the turn was started with, for the person who looks into how it went: the instruction
  // text, what it was handed, and whether it continues the conversation of the turn before.
  readonly instructions: string;
  readonly prompt: string;
  readonly resumed: boolean;
  readonly ran: Ran;
  // Settles when the session's process ends; with a text when it failed.
  readonly ended: Promise<string | null>;
  readonly stop: () => void;
}
// Starts one turn of the real session of a project's chat: the Claude command line with the
// chat's instruction text in place of its system prompt and the chat's own tools and the two that
// look things up on the web as its only tools: it has no shell and reads no file. It runs
// outside the repository, so that no project file steers it. Each turn leaves a conversation of
// its own that continues the one of `from`, so that a rewind can continue an earlier one. A turn
// under changed instructions continues none: the session's own earlier turns would pull it back
// to what the instructions said then, so it reads the chat's list anew.
// `more` is what the instructions end with for this project: the author's working preferences,
// how to read its folder where it has one (`files`), and how to keep the list of what is
// still to ask where that is switched on (`list`). A turn after a change to it reads the
// chat anew like one under changed instructions.
// `ran` is the model and effort to run with, by default the model the prototype always used.
// `heard` is told everything the session puts out while the turn runs.
export async function runTurn(
  project: string,
  input: readonly ChatEvent[],
  from: {
    readonly conversation: string;
    readonly rules?: string;
    readonly step?: PlanStep;
  } | null,
  {
    more,
    files,
    list,
    note = "",
    thread = null,
    step,
    ran = { model: CHAT_MODEL, effort: null },
  }: {
    readonly ran?: Ran;
    readonly more: string;
    readonly files: boolean;
    readonly list: boolean;
    readonly note?: string;
    // The plan whose own chat the turn is in: its session reads the planning instructions as
    // well, has the planning tools, and does not read the project's chat.
    readonly thread?: string | null;
    // The step of the plan the turn is in: it continues the conversation of the turn before only
    // where that ran in the same step.
    readonly step?: PlanStep | undefined;
  },
  heard: (said: Said) => void = () => undefined,
): Promise<Turn> {
  const conversation = crypto.randomUUID();
  const text = (await instructionsFor(thread)) + more;
  const rules = Bun.hash(text).toString(36);
  const resumed = from !== null && from.rules === rules && from.step === step;
  const anew =
    from === null || resumed
      ? ""
      : thread === null
        ? "This conversation of yours is new, and the chat is not: read it with chat-read first.\n"
        : isBuildThread(thread)
          ? "This conversation of yours is new, and this build is not: what stands of it is below.\n"
          : "This conversation of yours is new, and this planning is not: what stands of it is below.\n";
  const prompt = `Project: ${project}\n${anew}Turn input:\n${JSON.stringify(input, null, 1)}${note}`;
  const credential = credentials.getStore();
  if (credential?.project === project && credential.thread === thread)
    for (const tool of toolsForTurn(thread, files, list))
      if (!tool.reads) credential.tools.add(tool.name);
  const folder = await mkdtemp(join(tmpdir(), "lodge-chat-turn-"));
  const file = join(folder, "mcp.json");
  const clean = () => rm(folder, { recursive: true, force: true }).catch(() => undefined);
  try {
    await writeFile(file, toolServers(project, thread, files, list, credential?.secret ?? ""), {
      mode: 0o600,
    });
    const process = Bun.spawn(
      [
        "claude",
        "--print",
        prompt,
        "--model",
        ran.model,
        ...(ran.effort === null ? [] : ["--effort", ran.effort]),
        "--system-prompt",
        text,
        "--tools",
        BUILT_IN.join(","),
        "--mcp-config",
        file,
        "--allowedTools",
        ["mcp__lodge", ...BUILT_IN].join(" "),
        ...STREAM_ARGUMENTS,
        "--setting-sources",
        "local",
        "--strict-mcp-config",
        ...(resumed ? ["--resume", from.conversation, "--fork-session"] : []),
        "--session-id",
        conversation,
      ],
      {
        cwd: tmpdir(),
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    void readStream(process.stdout, heard);
    return {
      conversation,
      rules,
      instructions: text,
      prompt,
      resumed,
      ran,
      ended: process.exited
        .then(async (code) =>
          code === 0 ? null : (await new Response(process.stderr).text()).trim() || `exit ${code}`,
        )
        .finally(clean),
      stop: () => process.kill(),
    };
  } catch (error) {
    await clean();
    throw error;
  }
}
