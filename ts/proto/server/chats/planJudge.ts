import type { StepNote } from "../../shared/plans.ts";
import { type Ask, findingsIn, JSON_ONLY, sentence } from "./asking.ts";

// A plan as the check reads it: the part it is for, what the chat recorded for the part, and the
// steps in their order.
interface JudgedPlan {
  readonly project: string;
  readonly part: { readonly name: string; readonly text: string };
  // The statements of the part's records, by what holds each.
  readonly records: readonly { readonly id: string; readonly text: string }[];
  readonly steps: readonly {
    readonly id: string;
    readonly name: string;
    readonly text: string;
    readonly shows: string;
    readonly records: readonly string[];
    // The names of the steps it comes after, with the part of each that is another part's.
    readonly after: readonly string[];
    // Whether the proposal asks the go for it; the others have it already.
    readonly fresh: boolean;
  }[];
}
// Reads a part's plan and answers with what it found, each finding on one step; null where its
// answer cannot be read.
export type PlanJudge = (plan: JudgedPlan) => Promise<readonly StepNote[] | null>;

const prompt = ({ project, part, records, steps }: JudgedPlan) => {
  const label = new Map(records.map((record, at) => [record.id, `R${at + 1}`]));
  return `The project is called "${project}". One part of it, "${part.name}", is planned: ${part.text}
The plan splits the part into steps. Each step is built by one builder in one sitting, after the steps it names as coming before it. A step may leave things to later steps, and it may come after steps of other parts.

What is recorded for the part:
${records.map((record) => `${label.get(record.id)}: ${record.text}`).join("\n") || "(nothing)"}

The steps, in order:
${steps
  .map(
    (step, at) =>
      `S${at + 1} "${step.name}"${step.fresh ? "" : " (has the go already)"}: ${step.text}
  Done when: ${step.shows}
  Builds: ${step.records.map((id) => label.get(id) ?? id).join(", ") || "no record"}
  Comes after: ${step.after.map((name) => `"${name}"`).join(", ") || "nothing"}`,
  )
  .join("\n")}

Questions, about the steps that do not have the go yet:
A: Does a step need something that no step it comes after builds and that the project does not have yet? Then the finding names the step it should come after, or what is missing.
B: Does a step say it builds something that no record of the part says and that no other step needs?
C: Is a step's "Done when" something nobody could check by looking at the result or running it?
D: Does a record say something that none of the steps that build it covers?

${JSON_ONLY}: {"findings": [{"step": "<S number>", "finding": "<one sentence>"}]}.
An empty list means nothing is wrong. Report only what you are sure of, and nothing about wording.
That a step is small or large is no finding.
A finding is one plain sentence in British English that names steps by their names in double quotes, never by an S or R number.`;
};

// The check of a part's plan: one question set for the whole plan.
export const planJudge =
  (ask: Ask): PlanJudge =>
  async (plan) => {
    const answer = await ask(prompt(plan))
      .then(findingsIn)
      .catch(() => null);
    if (answer === null) return null;
    return answer.flatMap((each) => {
      const named = String(each["step"]).replace(/^["“]|["”]$/gu, "");
      const step =
        plan.steps[Number(named.slice(1)) - 1] ?? plan.steps.find((other) => other.name === named);
      const text = sentence(each);
      return step && text !== "" ? [{ step: step.id, text }] : [];
    });
  };
