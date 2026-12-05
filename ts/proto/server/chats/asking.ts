import { tmpdir } from "node:os";
import type { Ran } from "../../shared/sessions.ts";
import { readStream, type Said, STREAM_ARGUMENTS } from "./stream.ts";

export const CHECK_MODEL = "sonnet";
// What the model reads before each question: its role, what it may touch, and what to do where
// it cannot answer. The callers' prompts give the form of the answer.
export const ROLE = [
  "You check one thing about a software project.",
  "You have no tools and cannot read files, so everything you need is in the question.",
  "Answer exactly in the form the question asks for.",
  "If you cannot answer in that form, reply with one plain sentence that says what is missing, for example what the question lacks.",
  "Do not guess an answer.",
].join(" ");

// Puts one question to a model and answers with its text.
export type Ask = (prompt: string) => Promise<string>;

export const JSON_ONLY = "Answer with JSON only, no prose and no code fence";

// One question as it was put and answered, for the person who looks into how a check went.
export interface Asked {
  readonly prompt: string;
  readonly answer: string;
  // What the model thought before it answered, as the summaries it gave of it.
  readonly thinking: readonly string[];
  readonly ms: number;
  // What the model's answer cost, where the command line says.
  readonly tokens?: number | null;
  readonly dollars?: number | null;
}
// Tells of each question an asker answers, with how long the answer took.
export const noting =
  (ask: Ask, noted: (asked: Asked) => void): Ask =>
  async (prompt) => {
    const from = Date.now();
    const answer = await ask(prompt);
    noted({ prompt, answer, thinking: [], ms: Date.now() - from });
    return answer;
  };

// One question to the Claude command line, with no tool, outside the repository. `noted` is told
// of the question with what the model thought and answered. `how` gives the model and effort for
// each question, by default the model the prototype always used.
export const askClaude =
  (
    noted: (asked: Asked) => void = () => undefined,
    how: () => Ran = () => ({ model: CHECK_MODEL, effort: null }),
  ): Ask =>
  async (prompt) => {
    const from = Date.now();
    const { model, effort } = how();
    const run = Bun.spawn(
      [
        "claude",
        "--print",
        prompt,
        "--model",
        model,
        ...(effort === null ? [] : ["--effort", effort]),
        "--system-prompt",
        ROLE,
        "--tools",
        "",
        ...STREAM_ARGUMENTS,
        "--setting-sources",
        "local",
        "--strict-mcp-config",
      ],
      { cwd: tmpdir(), stdin: "ignore", stdout: "pipe", stderr: "ignore" },
    );
    const thinking: string[] = [];
    const texts: string[] = [];
    let end: Extract<Said, { kind: "end" }> | null = null;
    await readStream(run.stdout, (said) => {
      if (said.kind === "thinking") thinking.push(said.text);
      else if (said.kind === "text") texts.push(said.text);
      else if (said.kind === "end") end = said;
    });
    await run.exited;
    const ended = end as Extract<Said, { kind: "end" }> | null;
    const answer = ended?.answer ?? texts.join("\n");
    const [tokens, dollars] = [ended?.tokens ?? null, ended?.cost ?? null];
    noted({ prompt, answer, thinking, ms: Date.now() - from, tokens, dollars });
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
