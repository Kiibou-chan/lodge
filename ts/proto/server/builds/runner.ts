import { basename, relative } from "node:path";
import type { Ran } from "../../shared/sessions.ts";
import { readStream, STREAM_ARGUMENTS } from "../chats/stream.ts";

const INSTRUCTIONS = new URL("../../BUILD-SESSION.md", import.meta.url);
export const BUILDER_MODEL = process.env["LODGE_PROTO_BUILDER"] ?? "sonnet";
// What a builder may do without a check: read, search, and write files.
const FILE_TOOLS = ["Read", "Write", "Edit", "Glob", "Grep"];
// A builder also has a shell. Each command passes the command line's own check of what a session
// may do unasked (its permission mode "auto"), as in a session the author starts herself.
const TOOLS = [...FILE_TOOLS, "Bash"];
const WRITES = new Set(["Write", "Edit"]);

// How a builder's run ended: its report, or why there is none.
type Ended =
  | { readonly outcome: "built" | "asks"; readonly text: string }
  | { readonly outcome: "failed"; readonly text: string };
export interface BuildRun {
  readonly ended: Promise<Ended>;
  // The files written so far, from the folder.
  readonly files: () => readonly string[];
  readonly stop: () => void;
}

// A builder's last message as its report: the first line says how it ended.
function reportOf(answer: string): Ended {
  const [first = "", ...rest] = answer.trim().split("\n");
  const word = first.replace(/[^A-Za-z]/gu, "").toUpperCase();
  const text = rest.join("\n").trim();
  if (word === "BUILT" || word === "ASKS")
    return { outcome: word === "BUILT" ? "built" : "asks", text: text || answer.trim() };
  return {
    outcome: "failed",
    text:
      answer.trim() === ""
        ? "The builder ended without a report."
        : `The builder ended without saying whether the step is built:\n${answer.trim()}`,
  };
}

const COMMAND_LENGTH = 80;
const firstLine = (command: unknown) =>
  (typeof command === "string" ? (command.split("\n")[0] ?? "") : "").slice(0, COMMAND_LENGTH);

// Starts one builder on one step: the Claude command line in the project's folder, with the
// builder's instruction text in place of its system prompt, with file tools and a shell.
// `doing` is told what it reads, writes, and runs while it runs. `ran` is the model and effort to
// run with, by default the builder model the prototype was started with.
export async function runBuild(
  folder: string,
  prompt: string,
  doing: (status: string) => void,
  ran: Ran = { model: BUILDER_MODEL, effort: null },
): Promise<BuildRun> {
  const process = Bun.spawn(
    [
      "claude",
      "--print",
      prompt,
      "--model",
      ran.model,
      ...(ran.effort === null ? [] : ["--effort", ran.effort]),
      "--system-prompt",
      await Bun.file(INSTRUCTIONS).text(),
      "--tools",
      TOOLS.join(","),
      "--allowedTools",
      FILE_TOOLS.join(" "),
      "--permission-mode",
      "auto",
      ...STREAM_ARGUMENTS,
      "--setting-sources",
      "local",
      "--strict-mcp-config",
    ],
    { cwd: folder, stdin: "ignore", stdout: "pipe", stderr: "pipe" },
  );
  const files = new Set<string>();
  let answer: string | null = null;
  let stopped = false;
  const heard = readStream(process.stdout, (said) => {
    if (said.kind === "end") answer = said.answer;
    if (said.kind !== "use") return;
    if (said.name === "Bash") return doing(`Running ${firstLine(said.input["command"])}`);
    const asked = said.input["file_path"] ?? said.input["pattern"] ?? said.input["path"];
    // A path outside the folder is named by its last part alone.
    const within = typeof asked === "string" ? relative(folder, asked) || asked : "";
    const path = within.startsWith("..") ? basename(within) : within;
    if (WRITES.has(said.name) && path !== "") files.add(path);
    doing(
      `${WRITES.has(said.name) ? "Writing" : said.name === "Read" ? "Reading" : "Searching for"} ${path}`.trim(),
    );
  });
  return {
    files: () => [...files],
    stop: () => {
      stopped = true;
      process.kill();
    },
    ended: process.exited.then(async (code): Promise<Ended> => {
      await heard;
      if (stopped) return { outcome: "failed", text: "Stopped." };
      if (code !== 0 && answer === null)
        return {
          outcome: "failed",
          text: `The builder did not start: ${(await new Response(process.stderr).text()).trim() || `exit ${code}`}`,
        };
      return reportOf(answer ?? "");
    }),
  };
}
