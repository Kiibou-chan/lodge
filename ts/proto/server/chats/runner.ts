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
const toolServers = (project: string, files: boolean, list: boolean) =>
  JSON.stringify({
    mcpServers: {
      lodge: {
        command: process.execPath,
        args: [TOOL_SERVER],
        env: {
          LODGE_ORIGIN: ORIGIN,
          LODGE_PROJECT: project,
          LODGE_FILES: files ? "1" : "0",
          LODGE_LIST: list ? "1" : "0",
        },
      },
    },
  });

// A tool of its own that the session started or got the answer of, as its output says.
export type Use =
  | {
      readonly id: string;
      readonly name: string;
      readonly input: Readonly<Record<string, unknown>>;
    }
  | { readonly id: string; readonly failed: boolean };
// The built-in tools a session has beside the chat's own: it looks things up on the web.
const BUILT_IN = ["WebSearch", "WebFetch"];
interface Block {
  readonly type?: string;
  readonly id?: string;
  readonly name?: string;
  readonly input?: Readonly<Record<string, unknown>>;
  readonly tool_use_id?: string;
  readonly is_error?: boolean;
}
// Reads the session's output, one JSON message a line, and tells of each built-in tool it uses.
async function watch(output: ReadableStream<Uint8Array>, heard: (use: Use) => void) {
  const started = new Set<string>();
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of output) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const content = lineContent(line);
      for (const block of content) {
        if (block.type === "tool_use" && block.id && BUILT_IN.includes(block.name ?? "")) {
          started.add(block.id);
          heard({ id: block.id, name: block.name ?? "", input: block.input ?? {} });
        } else if (block.type === "tool_result" && started.delete(block.tool_use_id ?? ""))
          heard({ id: block.tool_use_id ?? "", failed: block.is_error === true });
      }
    }
  }
}
function lineContent(line: string): readonly Block[] {
  try {
    const content = (JSON.parse(line) as { message?: { content?: unknown } }).message?.content;
    return Array.isArray(content) ? (content as Block[]) : [];
  } catch {
    return [];
  }
}

export interface Turn {
  readonly conversation: string;
  // Which text of the instructions the turn runs under.
  readonly rules: string;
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
export async function runTurn(
  project: string,
  input: readonly ChatEvent[],
  from: { readonly conversation: string; readonly rules?: string } | null,
  { more, files, list }: { readonly more: string; readonly files: boolean; readonly list: boolean },
  heard: (use: Use) => void = () => undefined,
): Promise<Turn> {
  const conversation = crypto.randomUUID();
  const text = (await instructions()) + more;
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
      BUILT_IN.join(","),
      "--mcp-config",
      toolServers(project, files, list),
      "--allowedTools",
      ["mcp__lodge", ...BUILT_IN].join(" "),
      "--output-format",
      "stream-json",
      "--verbose",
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
  void watch(process.stdout, heard);
  return {
    conversation,
    rules,
    ended: process.exited.then(async (code) =>
      code === 0 ? null : (await new Response(process.stderr).text()).trim() || `exit ${code}`,
    ),
    stop: () => process.kill(),
  };
}
