import type { PlanNote } from "../../shared/planCalls.ts";
import { type Ask, findingsIn, JSON_ONLY, sentence } from "./asking.ts";

// A plan as the check reads it: the part it is for, what the chat recorded for the part, and the
// steps in their order.
interface JudgedPlan {
  readonly project: string;
  // The part or subpart the plan is of, with the lines of its contract.
  readonly part: { readonly name: string; readonly text: string; readonly sub: boolean };
  readonly contract: readonly string[];
  // The statements of the part's records, by what holds each.
  readonly records: readonly { readonly id: string; readonly text: string }[];
  readonly steps: readonly {
    readonly id: string;
    readonly name: string;
    readonly text: string;
    readonly shows: string;
    // Whether the row is a subpart, which gets a plan of its own later.
    readonly sub: boolean;
    readonly records: readonly string[];
    // What it needs of other rows and parts, each as words.
    readonly needs: readonly string[];
    // The lines of the contract it works on, each as its mark and which part of it where only a part.
    readonly lines: readonly string[];
    // Whether the proposal asks the go for it; the others have it already.
    readonly fresh: boolean;
  }[];
}
// Reads a part's plan and answers with what it found, each finding on one step or on one line of
// the contract; null where its answer cannot be read.
export type PlanJudge = (plan: JudgedPlan) => Promise<readonly PlanNote[] | null>;

const prompt = ({ project, part, contract, records, steps }: JudgedPlan) => {
  const label = new Map(records.map((record, at) => [record.id, `R${at + 1}`]));
  return `You check the plan of one part, and you read only this text.
The project is called "${project}". One ${part.sub ? "subpart of a part" : "part"} of it, "${part.name}", is planned: ${part.text}
The plan splits it into pieces. A piece is a step or a subpart.
A step is built by one builder in one session of work. A subpart is planned later on its own and says here only what it can do when it is built.
A piece says what it needs of other pieces and parts: only what the other promises (its contract), its shape of the code, or the other one built. A step is built only after what it needs built. A step may leave things to later pieces.

Its contract, which says what it can do when every piece is built, each line with its mark:
${contract.map((line, at) => `L${at + 1}: ${line}`).join("\n") || "(none)"}

What is recorded for it:
${records.map((record) => `${label.get(record.id)}: ${record.text}`).join("\n") || "(nothing)"}

The pieces, in order:
${steps
  .map(
    (step, at) =>
      `S${at + 1} "${step.name}"${step.sub ? " (a subpart)" : ""}${step.fresh ? "" : " (approved already)"}: ${step.text}
  How one sees that it is built: ${step.sub ? "(a subpart has none)" : step.shows}
  Builds: ${step.records.map((id) => label.get(id) ?? id).join(", ") || "no record"}
  Needs: ${step.needs.join(", ") || "nothing"}
  Works on: ${step.lines.join(", ") || "no line"}`,
  )
  .join("\n")}

Questions, about the pieces that are not approved yet:
A: Does a piece need something that nothing it needs built builds and that the project does not have yet? Then the finding names the piece it needs built, or what is missing.
B: Does a piece say it builds something that no record of the part says and that no other piece needs?
C: Is the line "How one sees that it is built" of a piece something nobody could check by looking at the result or running it?
D: Does a record say something that none of the pieces that build it covers?
E: Where pieces work on only a part of a line, does what those parts name leave some of the line that no piece builds? Then the finding is on the line.

${JSON_ONLY}: {"findings": [{"piece": "<S number>", "finding": "<one sentence>"}]}, with "line": "<L number>" in place of "piece" for a finding on a line.
An empty list means nothing is wrong. Report only what you are sure of, and leave out wording.
That a piece is small or large is no finding.
A finding is one plain sentence in British English. Name pieces by their names in double quotes, never by an S, R, or L number, because the author does not see the numbers.
Quote the line, record, or step that shows what is wrong. Mark what you could not check as unchecked.`;
};

// The check of a part's plan: one question set for the whole plan.
export const planJudge =
  (ask: Ask): PlanJudge =>
  async (plan) => {
    const answer = await ask(prompt(plan))
      .then(findingsIn)
      .catch(() => null);
    if (answer === null) return null;
    return answer.flatMap((each): PlanNote[] => {
      const text = sentence(each);
      const line = Number(String(each["line"] ?? "").replace(/^L/u, ""));
      if (each["line"] !== undefined)
        return Number.isInteger(line) && line >= 1 && line <= plan.contract.length && text !== ""
          ? [{ line, text }]
          : [];
      const named = String(each["piece"] ?? each["step"]).replace(/^["“]|["”]$/gu, "");
      const step =
        plan.steps[Number(named.slice(1)) - 1] ?? plan.steps.find((other) => other.name === named);
      return step && text !== "" ? [{ step: step.id, text }] : [];
    });
  };
