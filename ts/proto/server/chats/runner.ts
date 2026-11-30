import { tmpdir } from "node:os";
import type { ChatEvent } from "./types.ts";

const INSTRUCTIONS = new URL("../../SESSION-CHAT.md", import.meta.url);
const MODEL = "sonnet";
// The instructions name the prototype's usual address; a run on another port calls its own.
const PORT = process.env["PORT"] ?? "4600";
const instructions = async () =>
  (await Bun.file(INSTRUCTIONS).text()).replaceAll("localhost:4600", `localhost:${PORT}`);

export interface Turn {
  readonly conversation: string;
  // Settles when the session's process ends; with a text when it failed.
  readonly ended: Promise<string | null>;
  readonly stop: () => void;
}
// Starts one turn of the real session of a project's chat: the Claude command line with the
// chat's instruction text in place of its system prompt and the shell as its only tool. It runs
// outside the repository, so that no project file steers it. Each turn leaves a conversation of
// its own that continues the one of `from`, so that a rewind can continue an earlier one.
export async function runTurn(
  project: string,
  input: readonly ChatEvent[],
  from: string | null,
): Promise<Turn> {
  const conversation = crypto.randomUUID();
  const process = Bun.spawn(
    [
      "claude",
      "--print",
      `Project: ${project}\nTurn input:\n${JSON.stringify(input, null, 1)}`,
      "--model",
      MODEL,
      "--system-prompt",
      await instructions(),
      "--tools",
      "Bash",
      "--allowedTools",
      "Bash(curl:*)",
      "--setting-sources",
      "local",
      "--strict-mcp-config",
      ...(from === null ? [] : ["--resume", from, "--fork-session"]),
      "--session-id",
      conversation,
    ],
    { cwd: tmpdir(), stdin: "ignore", stdout: "ignore", stderr: "pipe" },
  );
  return {
    conversation,
    ended: process.exited.then(async (code) =>
      code === 0 ? null : (await new Response(process.stderr).text()).trim() || `exit ${code}`,
    ),
    stop: () => process.kill(),
  };
}
