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
  return `The project is called "${project}". One ${part.sub ? "subpart of a part" : "part"} of it, "${part.name}", is planned: ${part.text}
The plan splits it into rows. A row is a step, which one builder builds in one sitting, or a subpart, which is planned further on its own later and says here only what it can do when it is built. A row says what it needs of other rows and parts: only what the other promises (its contract), its shape of the code, or the other one built. A step is built only after what it needs built. A step may leave things to later rows.

Its contract, which says what it can do when every row is built, each line with its mark:
${contract.map((line, at) => `L${at + 1}: ${line}`).join("\n") || "(none)"}

What is recorded for it:
${records.map((record) => `${label.get(record.id)}: ${record.text}`).join("\n") || "(nothing)"}

The steps, in order:
${steps
  .map(
    (step, at) =>
      `S${at + 1} "${step.name}"${step.sub ? " (a subpart)" : ""}${step.fresh ? "" : " (has the go already)"}: ${step.text}
  Done when: ${step.sub ? "(a subpart has none)" : step.shows}
  Builds: ${step.records.map((id) => label.get(id) ?? id).join(", ") || "no record"}
  Needs: ${step.needs.join(", ") || "nothing"}
  Works on: ${step.lines.join(", ") || "no line"}`,
  )
  .join("\n")}

Questions, about the steps that do not have the go yet:
A: Does a step need something that nothing it needs built builds and that the project does not have yet? Then the finding names the step it needs built, or what is missing.
B: Does a step say it builds something that no record of the part says and that no other step needs?
C: Is a step's "Done when" something nobody could check by looking at the result or running it?
D: Does a record say something that none of the rows that build it covers?
E: Where rows work on only a part of a line, does what those parts name leave some of the line that no row builds? Then the finding is on the line.

${JSON_ONLY}: {"findings": [{"step": "<S number>", "finding": "<one sentence>"}]}, with "line": "<L number>" in place of "step" for a finding on a line.
An empty list means nothing is wrong. Report only what you are sure of, and nothing about wording.
That a step is small or large is no finding.
A finding is one plain sentence in British English that names steps by their names in double quotes, never by an S, R, or L number.`;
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
      const named = String(each["step"]).replace(/^["“]|["”]$/gu, "");
      const step =
        plan.steps[Number(named.slice(1)) - 1] ?? plan.steps.find((other) => other.name === named);
      return step && text !== "" ? [{ step: step.id, text }] : [];
    });
  };
