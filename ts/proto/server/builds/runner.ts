import { basename, relative } from "node:path";
import type { Fresh } from "../../shared/build.ts";
import type { Ran } from "../../shared/sessions.ts";
import { readStream, STREAM_ARGUMENTS } from "../chats/stream.ts";

const INSTRUCTIONS = new URL("../../BUILD-SESSION.md", import.meta.url);
export const BUILDER_MODEL = process.env["LODGE_PROTO_BUILDER"] ?? "sonnet";
// What a builder may do without a check: read, search, and write files, and call lodge.
const FILE_TOOLS = ["Read", "Write", "Edit", "Glob", "Grep"];
// A builder also has a shell. Each command passes the command line's own check of what a session
// may do unasked (its permission mode "auto"), as in a session the author starts herself.
const TOOLS = [...FILE_TOOLS, "Bash"];
const WRITES = new Set(["Write", "Edit"]);
const PORT = process.env["PORT"] ?? "4600";
const TOOL_SERVER = new URL("./toolServer.ts", import.meta.url).pathname;
const OUTPUT_LENGTH = 4000;
// The calls to lodge, which the build's journal notes as lodge answers them.
const OWN = "mcp__lodge__";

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

// A path the builder named, from the folder; one outside it by its last part alone.
const pathIn = (folder: string, asked: unknown) => {
  const within = typeof asked === "string" ? relative(folder, asked) || asked : "";
  return within.startsWith("..") ? basename(within) : within;
};

// The one tool server a builder's command line starts, with the build its calls belong to.
const toolServers = (project: string, run: string) =>
  JSON.stringify({
    mcpServers: {
      lodge: {
        command: process.execPath,
        args: [TOOL_SERVER],
        env: { LODGE_ORIGIN: `http://localhost:${PORT}`, LODGE_PROJECT: project, LODGE_RUN: run },
      },
    },
  });

// Starts one builder on one step: the Claude command line in the project's folder, with the
// builder's instruction text in place of its system prompt, with file tools, a shell, and
// lodge's calls for builders. `heard` is told each read, write, search, and command, each
// command's output, and the cost once the run ends. `ran` is the model and effort to run with,
// by default the builder model the prototype was started with.
export async function runBuild(
  folder: string,
  prompt: string,
  build: { readonly project: string; readonly run: string },
  heard: (entry: Fresh) => void,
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
      "--mcp-config",
      toolServers(build.project, build.run),
      "--allowedTools",
      [...FILE_TOOLS, "mcp__lodge"].join(" "),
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
  const commands = new Set<string>();
  let answer: string | null = null;
  let stopped = false;
  const listened = readStream(process.stdout, (said) => {
    if (said.kind === "end") {
      answer = said.answer;
      heard({ kind: "cost", cost: { tokens: said.tokens, dollars: said.cost } });
    } else if (said.kind === "result" && commands.has(said.id))
      heard({
        kind: "output",
        use: said.id,
        failed: said.failed,
        text: said.text.slice(-OUTPUT_LENGTH),
      });
    if (said.kind !== "use" || said.name.startsWith(OWN)) return;
    if (said.name === "Bash") {
      commands.add(said.id);
      return heard({ kind: "command", use: said.id, command: String(said.input["command"]) });
    }
    const path = pathIn(
      folder,
      said.input["file_path"] ?? said.input["pattern"] ?? said.input["path"],
    );
    if (WRITES.has(said.name) && path !== "") files.add(path);
    heard({
      kind: WRITES.has(said.name) ? "write" : said.name === "Read" ? "read" : "search",
      path,
    });
  });
  return {
    files: () => [...files],
    stop: () => {
      stopped = true;
      process.kill();
    },
    ended: process.exited.then(async (code): Promise<Ended> => {
      await listened;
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
