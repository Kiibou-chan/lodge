import { lineMark, unworkedLines } from "../../shared/lines.ts";
import type { Need, PlanNote } from "../../shared/planCalls.ts";
import { type Plan, planningOf, stepsOf } from "../../shared/plans.ts";
import type { Seeder } from "../seed/agent.ts";
import type { ChatLog } from "./log.ts";
import type { PlanJudge } from "./planJudge.ts";
import { recordsFor } from "./planning.ts";
import { partOf, recordsOf } from "./roadmap.ts";

// What a check finds about the plan a session is about to propose for a part: the part's line,
// the statements of its records, and the steps with what each needs and the contract lines each
// works on; and, without a model, each line of the contract that no row works on. Null where
// the model's answer could not be read and no line is unworked.
export async function reviewPlan(
  judge: PlanJudge,
  seeder: Seeder,
  log: ChatLog,
  project: string,
  plan: Plan,
): Promise<readonly PlanNote[] | null> {
  const part = partOf(log, plan.part);
  const planning = planningOf(log.events);
  const all = stepsOf(planning.plans);
  const own = recordsFor(log, plan);
  const statement = async (record: string, title: string) => {
    const shown = await seeder
      .agent("show", { ref: record, reasoning: false, provenance: false })
      .catch(() => null);
    return (shown?.["level1"] as { statement?: string } | undefined)?.statement ?? title;
  };
  const WORDS = { contract: "the contract of", shape: "the shape of the code of", built: "built:" };
  // What a row needs, as words; a row of another plan is named with its plan.
  const needed = ({ on, of }: Need) => {
    const step = all.get(on);
    const name = planning.names.get(on) ?? on;
    const other =
      step && step.under !== plan.of ? ` (of “${planning.names.get(step.under) ?? ""}”)` : "";
    return `${WORDS[of]} "${name}"${other}`;
  };
  const judged = await judge({
    project,
    part: { name: plan.name, text: plan.text, sub: plan.parent !== null },
    contract: plan.contract.lines.map((line) => line.text),
    records: await Promise.all(
      recordsOf(log, part)
        .filter((each) => own.includes(each.ref))
        .map(async (each) => ({ id: each.ref, text: await statement(each.ref, each.title) })),
    ),
    steps: plan.steps.map((step) => ({
      id: step.id,
      name: step.name,
      text: step.text,
      shows: step.shows,
      sub: step.sub,
      records: step.records,
      needs: step.needs.map(needed),
      lines: step.lines.map(({ line, part }) =>
        part === undefined ? lineMark(line) : `${lineMark(line)} (only: ${part})`,
      ),
      fresh: step.state === "draft",
    })),
  });
  const unworked = unworkedLines(plan).map(
    ({ line }): PlanNote => ({ line, text: "No row works on this line." }),
  );
  return judged === null && unworked.length === 0 ? null : [...unworked, ...(judged ?? [])];
}

// What a session is told once when the check found something in the plan it proposes.
export function planSentBack(plan: Plan, notes: readonly PlanNote[]): string {
  const names = new Map(plan.steps.map((step) => [step.id, step.name]));
  const lines = plan.contract.lines;
  return [
    "Not proposed yet. A check of the plan found:",
    ...notes.map((each) =>
      "step" in each
        ? `- ${each.step} “${names.get(each.step) ?? ""}”: ${each.text}`
        : `- line ${each.line} of the contract, “${lines[each.line - 1]?.text ?? ""}”: ${each.text}`,
    ),
    'Fix what you agree with, with step-edit, step-drop, and step, naming in "lines" the lines each row works on, and leave what you find wrong. Then propose the plan again. What the check still finds then is a problem you did not fix: the plan waits for the author whatever she chose, and she sees each finding on its row.',
  ].join("\n");
}
