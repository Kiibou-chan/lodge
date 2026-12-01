import { tmpdir } from "node:os";

const MODEL = "sonnet";
const ROLE =
  "You check one thing about a software project. You answer exactly in the format asked for.";

// Puts one question to a model and answers with its text.
export type Ask = (prompt: string) => Promise<string>;

export const JSON_ONLY = "Answer with JSON only, no prose and no code fence";

// One question to the Claude command line, with no tool, outside the repository.
export const askClaude: Ask = async (prompt) => {
  const run = Bun.spawn(
    [
      "claude",
      "--print",
      prompt,
      "--model",
      MODEL,
      "--system-prompt",
      ROLE,
      "--tools",
      "",
      "--setting-sources",
      "local",
      "--strict-mcp-config",
    ],
    { cwd: tmpdir(), stdin: "ignore", stdout: "pipe", stderr: "ignore" },
  );
  const answer = await new Response(run.stdout).text();
  await run.exited;
  return answer;
};
// One question to a command of the person's choosing, which takes it as its last argument: a
// stand-in for the model where the prototype is tried without one.
export const askCommand =
  (command: readonly string[]): Ask =>
  async (prompt) => {
    const run = Bun.spawn([...command, prompt], { stdin: "ignore", stdout: "pipe" });
    const answer = await new Response(run.stdout).text();
    await run.exited;
    return answer;
  };

// The findings in a model's answer as it gave them; null where the answer cannot be read.
export function findingsIn(answer: string): readonly Readonly<Record<string, unknown>>[] | null {
  try {
    const { findings } = JSON.parse(answer.replace(/^```(?:json)?|```$/gu, "").trim()) as {
      findings: unknown;
    };
    return Array.isArray(findings) ? findings : null;
  } catch {
    return null;
  }
}
// The sentence of one finding, with straight double quotes turned into curly ones; empty where
// it has none.
export const sentence = (finding: Readonly<Record<string, unknown>>) =>
  typeof finding["finding"] === "string"
    ? finding["finding"].trim().replace(/"([^"]+)"/gu, "“$1”")
    : "";
