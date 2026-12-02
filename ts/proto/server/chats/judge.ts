import { type Ask, findingsIn, JSON_ONLY, sentence } from "./asking.ts";
import type { Verdict } from "./types.ts";

// A part as the check reads it: what it says it is, and what the chat holds for it.
interface JudgedPart {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  // Whether the proposal asks the go for it; the others are on the roadmap already.
  readonly fresh: boolean;
  // Its records, each with the names of the other parts it belongs to as well.
  readonly records: readonly { readonly text: string; readonly also: readonly string[] }[];
  // Its open points; one that waits is asked when the part is planned, and not before.
  readonly points: readonly { readonly text: string; readonly waits: boolean }[];
}
// Reads a roadmap and answers with what it found, each finding on one part.
export type Judge = (project: string, parts: readonly JudgedPart[]) => Promise<Verdict>;

const FRAME = (project: string) =>
  `The project is called "${project}". Its roadmap lists parts in the order they are done. Each part gets one plan and is built on its own.`;
const ANSWER = `${JSON_ONLY}: {"findings": [{"part": "<P number>", "finding": "<one sentence>"}]}.
An empty list means nothing is wrong. Report only what you are sure of, and nothing about wording.
An open question that is left for when its part is planned is meant to wait, and is no finding.
A record marked as shared with other parts is built by those parts together: this part builds only what its own line covers of it, and the rest is no finding.
A finding is one plain sentence in British English that names parts by their names in double quotes, never by a P or R number.`;

const label = (at: number) => `P${at + 1}`;
const body = (part: JudgedPart) =>
  [
    ...part.records.map(
      ({ text, also }, at) =>
        `  R${at + 1}${also.length > 0 ? `, shared with ${also.map((name) => `"${name}"`).join(" and ")}` : ""}: ${text}`,
    ),
    ...part.points.map(
      ({ text, waits }) =>
        `  Open question${waits ? ", left for when this part is planned" : ""}: ${text}`,
    ),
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
C: Does the part's line say something about another part, about a record, or about the roadmap, where it should say only what this part is?

${ANSWER}`;
// Asks about the roadmap as a whole: the order of its parts, and their size.
const aboutAll = (project: string, parts: readonly JudgedPart[]) =>
  `${FRAME(project)}

The roadmap, in order:
${parts.map((part, at) => `${line(part, at)}\n${body(part)}`).join("\n")}

Questions about the roadmap:
D: Does a part need something that a part placed after it builds?
E: Is a part more than one plan's worth, so that it should be split?

${ANSWER}`;

// The check of a roadmap: one question set for each part the proposal asks the go for, and one
// for the roadmap as a whole, all at once. It failed where one of its answers cannot be read.
export const roadmapJudge =
  (ask: Ask): Judge =>
  async (project, parts) => {
    const prompts = [
      ...parts.flatMap((part, at) => (part.fresh ? [aboutOne(project, parts, at)] : [])),
      aboutAll(project, parts),
    ];
    const answers = await Promise.all(
      prompts.map((prompt) =>
        ask(prompt)
          .then(findingsIn)
          .catch(() => null),
      ),
    );
    const findings = answers.flatMap((answer) =>
      (answer ?? []).flatMap((each) => {
        const part = parts[Number(String(each["part"]).slice(1)) - 1];
        const text = sentence(each);
        return part && text !== "" ? [{ part: part.id, text }] : [];
      }),
    );
    if (answers.includes(null)) return { outcome: "failed", findings: [] };
    return { outcome: findings.length > 0 ? "found" : "clean", findings };
  };
