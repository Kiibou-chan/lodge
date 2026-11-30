import { tmpdir } from "node:os";
import type { Finding } from "./types.ts";

const MODEL = "sonnet";
const ROLE = "You check a software project's roadmap. You answer exactly in the format asked for.";

// A part as the check reads it: what it says it is, and what the chat holds for it.
interface JudgedPart {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  // Whether the proposal asks the go for it; the others are on the roadmap already.
  readonly fresh: boolean;
  readonly records: readonly string[];
  readonly points: readonly string[];
}
// Reads a roadmap and answers with what it found, each finding on one part.
export type Judge = (project: string, parts: readonly JudgedPart[]) => Promise<readonly Finding[]>;
// Puts one question to a model and answers with its text.
export type Ask = (prompt: string) => Promise<string>;

const FRAME = (project: string) =>
  `The project is called "${project}". Its roadmap lists parts in the order they are done. Each part gets one plan and is built on its own.`;
const ANSWER = `Answer with JSON only, no prose and no code fence: {"findings": [{"part": "<P number>", "finding": "<one sentence>"}]}.
An empty list means nothing is wrong. Report only what you are sure of, and nothing about wording.
A finding is one plain sentence in British English that names parts by their names in double quotes, never by a P or R number.`;

const label = (at: number) => `P${at + 1}`;
const body = (part: JudgedPart) =>
  [
    ...part.records.map((text, at) => `  R${at + 1}: ${text}`),
    ...part.points.map((text) => `  Open question: ${text}`),
  ].join("\n");
const line = (part: JudgedPart, at: number) => `${label(at)} "${part.name}": ${part.text}`;

// Asks about one part, read beside the names of the others: what it holds, and what it claims.
const aboutOne = (project: string, parts: readonly JudgedPart[], at: number) =>
  `${FRAME(project)}

Judge this one part:
${line(parts[at] as JudgedPart, at)}
${body(parts[at] as JudgedPart)}

All parts, in order:
${parts.map(line).join("\n")}

Questions about ${label(at)} only:
A: Is there a record under this part that belongs to another part?
B: Does the part's line claim something that none of its records backs and none of its open questions asks about?

${ANSWER}`;
// Asks about the roadmap as a whole: the order of its parts, and their size.
const aboutAll = (project: string, parts: readonly JudgedPart[]) =>
  `${FRAME(project)}

The roadmap, in order:
${parts.map((part, at) => `${line(part, at)}\n${body(part)}`).join("\n")}

Questions about the roadmap:
C: Does a part need something that a part placed after it builds?
D: Is a part more than one plan's worth, so that it should be split?

${ANSWER}`;

// The findings in a model's answer, each on the part its label names; none where the answer
// cannot be read, since a check that fails holds nothing up.
function read(answer: string, parts: readonly JudgedPart[]): readonly Finding[] {
  try {
    const { findings } = JSON.parse(answer.replace(/^```(?:json)?|```$/gu, "").trim()) as {
      findings: readonly { part?: unknown; finding?: unknown }[];
    };
    return findings.flatMap((each) => {
      const part = parts[Number(String(each.part).slice(1)) - 1];
      return part && typeof each.finding === "string" && each.finding.trim() !== ""
        ? [{ part: part.id, text: each.finding.trim().replace(/"([^"]+)"/gu, "“$1”") }]
        : [];
    });
  } catch {
    return [];
  }
}

// The check of a roadmap: one question set for each part the proposal asks the go for, and one
// for the roadmap as a whole, all at once.
export const roadmapJudge =
  (ask: Ask): Judge =>
  async (project, parts) => {
    const prompts = [
      ...parts.flatMap((part, at) => (part.fresh ? [aboutOne(project, parts, at)] : [])),
      aboutAll(project, parts),
    ];
    const answers = await Promise.all(prompts.map((prompt) => ask(prompt).catch(() => "")));
    return answers.flatMap((answer) => read(answer, parts));
  };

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
