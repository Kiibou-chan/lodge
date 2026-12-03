import { type Ask, findingsIn, JSON_ONLY, sentence } from "./asking.ts";
import type { Verdict } from "./types.ts";

// A part as the check reads it: what it says it is, and what the chat holds for it.
interface JudgedPart {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  // Whether the proposal asks the go for it; the others are on the roadmap already.
  readonly fresh: boolean;
  // The lines of its contract: what it can do when it is built.
  readonly contract: readonly string[];
  // Its records, each with the names of the other parts it belongs to as well.
  readonly records: readonly { readonly text: string; readonly also: readonly string[] }[];
  // Its open points; one that waits is asked when the part is planned, and not before.
  readonly points: readonly { readonly text: string; readonly waits: boolean }[];
  // What it needs of other parts, each as words.
  readonly needs: readonly string[];
}
// Reads a roadmap and answers with what it found, each finding on one part.
export type Judge = (project: string, parts: readonly JudgedPart[]) => Promise<Verdict>;

const FRAME = (project: string) =>
  `The project is called "${project}". Its roadmap lists parts in an order in which they can be planned and built, each on its own in some form. A part is split into smaller steps only when it is planned, and those steps may depend on steps of other parts, so the building may leave this order later. That a part is fully used or seen only once another part exists is nothing wrong.`;
const ANSWER = `${JSON_ONLY}: {"findings": [{"part": "<P number>", "finding": "<one sentence>"}]}.
An empty list means nothing is wrong. Report only what you are sure of, and nothing about wording.
An open question that is left for when its part is planned is meant to wait, and is no finding.
A record marked as shared with other parts is built by those parts together: each part builds its portion of it, and that is no finding.
A finding is one plain sentence in British English that names parts by their names in double quotes, never by a P or R number.`;

const label = (at: number) => `P${at + 1}`;
const body = (part: JudgedPart) =>
  [
    ...part.contract.map((text) => `  Contract line: ${text}`),
    ...part.records.map(
      ({ text, also }, at) =>
        `  R${at + 1}${also.length > 0 ? `, shared with ${also.map((name) => `"${name}"`).join(" and ")}` : ""}: ${text}`,
    ),
    ...part.points.map(
      ({ text, waits }) =>
        `  Open question${waits ? ", left for when this part is planned" : ""}: ${text}`,
    ),
    ...part.needs.map((text) => `  Needs: ${text}`),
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
A: Is there a record under this part that this part builds nothing of, so that it belongs to another part alone? Or a record that this part and another part each build a portion of, and that is not marked as shared with that part? Then the finding says which part it should be shared with.
B: Does the part's line claim something that none of its records backs and none of its open questions asks about?
C: Does the part's line say something about another part, about a record, or about the roadmap, where it should say only what this part is?
D: Does a line of the part's contract say something that none of its records backs and none of its open questions asks about? Or does a contract line say what another part in the list does, so that it belongs to that part's contract?
E: Does a record of the part say something the part has to do that no line of its contract covers?
F: Does the part need another part built before it is planned where that part's contract or shape would do, so that its planning waits for nothing? Or can it only be worked out once another part exists, as when it changes or measures that part's code, and its needs do not say "built before it is planned"?

${ANSWER}`;
// Asks about the roadmap as a whole: whether a part holds unrelated things. What a part needs of another is
// settled when the parts are planned, and is not asked here.
const aboutAll = (project: string, parts: readonly JudgedPart[]) =>
  `${FRAME(project)}

The roadmap, in order:
${parts.map((part, at) => `${line(part, at)}\n${body(part)}`).join("\n")}

Questions about the roadmap:
D: Does a part hold two things that have nothing to do with each other, so that nobody would plan them together? That a part is large, or holds several pieces of work on one subject, is nothing wrong: it is split into steps when it is planned.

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
        // A model names the part by its P number, and now and then by its name instead, with or
        // without quotes.
        const named = String(each["part"]).replace(/^["“]|["”]$/gu, "");
        const part =
          parts[Number(named.slice(1)) - 1] ?? parts.find((other) => other.name === named);
        const text = sentence(each);
        return part && text !== "" ? [{ part: part.id, text }] : [];
      }),
    );
    if (answers.includes(null)) return { outcome: "failed", findings: [] };
    return { outcome: findings.length > 0 ? "found" : "clean", findings };
  };
