import { tmpdir } from "node:os";
import type { ChatEvent } from "./types.ts";

const INSTRUCTIONS = new URL("../../SESSION-CHAT.md", import.meta.url);
const MODEL = "sonnet";
// The instructions name the prototype's usual address; a run on another port calls its own.
const PORT = process.env["PORT"] ?? "4600";
const ORIGIN = `http://localhost:${PORT}`;
const TOOL_SERVER = new URL("./toolServer.ts", import.meta.url).pathname;
const instructions = () => Bun.file(INSTRUCTIONS).text();
// The one tool server a turn's command line starts, and the project its calls are about.
const toolServers = (project: string) =>
  JSON.stringify({
    mcpServers: {
      lodge: {
        command: process.execPath,
        args: [TOOL_SERVER],
        env: { LODGE_ORIGIN: ORIGIN, LODGE_PROJECT: project },
      },
    },
  });

export interface Turn {
  readonly conversation: string;
  // Which text of the instructions the turn runs under.
  readonly rules: string;
  // Settles when the session's process ends; with a text when it failed.
  readonly ended: Promise<string | null>;
  readonly stop: () => void;
}
// Starts one turn of the real session of a project's chat: the Claude command line with the
// chat's instruction text in place of its system prompt and the chat's own tools as its only
// tools: it has no shell and reads no file. It runs
// outside the repository, so that no project file steers it. Each turn leaves a conversation of
// its own that continues the one of `from`, so that a rewind can continue an earlier one. A turn
// under changed instructions continues none: the session's own earlier turns would pull it back
// to what the instructions said then, so it reads the chat's list anew.
// `preferences` is the author's working preferences as the instructions end with them; a turn
// after a change to them reads the chat anew like one under changed instructions.
export async function runTurn(
  project: string,
  input: readonly ChatEvent[],
  from: { readonly conversation: string; readonly rules?: string } | null,
  preferences = "",
): Promise<Turn> {
  const conversation = crypto.randomUUID();
  const text = (await instructions()) + preferences;
  const rules = Bun.hash(text).toString(36);
  const resumed = from !== null && from.rules === rules;
  const anew =
    from !== null && !resumed
      ? "This conversation of yours is new, and the chat is not: read it with chat-read first.\n"
      : "";
  const process = Bun.spawn(
    [
      "claude",
      "--print",
      `Project: ${project}\n${anew}Turn input:\n${JSON.stringify(input, null, 1)}`,
      "--model",
      MODEL,
      "--system-prompt",
      text,
      "--tools",
      "",
      "--mcp-config",
      toolServers(project),
      "--allowedTools",
      "mcp__lodge",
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
      stdout: "ignore",
      stderr: "pipe",
    },
  );
  return {
    conversation,
    rules,
    ended: process.exited.then(async (code) =>
      code === 0 ? null : (await new Response(process.stderr).text()).trim() || `exit ${code}`,
    ),
    stop: () => process.kill(),
  };
}
