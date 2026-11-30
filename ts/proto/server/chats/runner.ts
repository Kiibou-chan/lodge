import { tmpdir } from "node:os";
import type { ChatEvent } from "./types.ts";

const INSTRUCTIONS = new URL("../../SESSION-CHAT.md", import.meta.url);
const MODEL = "sonnet";

export interface Turn {
  // Settles when the session's process ends; with a text when it failed.
  readonly ended: Promise<string | null>;
  readonly stop: () => void;
}
// The conversation of the session that answers in a project's chat, kept for as long as the
// prototype runs.
const conversations = new Map<string, string>();

// Starts one turn of the real session of a project's chat: the Claude command line, continuing
// that project's conversation, with the chat's instruction text in place of its system prompt and
// the shell as its only tool. It runs outside the repository, so that no project file steers it.
export async function runTurn(project: string, input: readonly ChatEvent[]): Promise<Turn> {
  const known = conversations.get(project);
  const conversation = known ?? crypto.randomUUID();
  conversations.set(project, conversation);
  const process = Bun.spawn(
    [
      "claude",
      "--print",
      `Project: ${project}\nTurn input:\n${JSON.stringify(input, null, 1)}`,
      "--model",
      MODEL,
      "--system-prompt",
      await Bun.file(INSTRUCTIONS).text(),
      "--tools",
      "Bash",
      "--allowedTools",
      "Bash(curl:*)",
      "--setting-sources",
      "local",
      "--strict-mcp-config",
      known ? "--resume" : "--session-id",
      conversation,
    ],
    { cwd: tmpdir(), stdin: "ignore", stdout: "ignore", stderr: "pipe" },
  );
  return {
    ended: process.exited.then(async (code) =>
      code === 0 ? null : (await new Response(process.stderr).text()).trim() || `exit ${code}`,
    ),
    stop: () => process.kill(),
  };
}
