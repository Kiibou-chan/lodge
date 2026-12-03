import { type Plan, planOn, plansOf, type StepNote, stepsOf } from "../../shared/plans.ts";
import type { Seeder } from "../seed/agent.ts";
import type { ChatLog } from "./log.ts";
import type { PlanJudge } from "./planJudge.ts";
import { recordsFor } from "./planning.ts";
import { partOf, recordsOf } from "./roadmap.ts";

// What a check finds about the plan a session is about to propose for a part: the part's line,
// the statements of its records, and the steps with what each comes after. Null where the check
// could not be read.
export async function reviewPlan(
  judge: PlanJudge,
  seeder: Seeder,
  log: ChatLog,
  project: string,
  plan: Plan,
): Promise<readonly StepNote[] | null> {
  const part = partOf(log, plan.part);
  const plans = plansOf(log.events);
  const all = stepsOf(plans);
  const own = recordsFor(log, plan);
  const statement = async (record: string, title: string) => {
    const shown = await seeder
      .agent("show", { ref: record, reasoning: false, provenance: false })
      .catch(() => null);
    return (shown?.["level1"] as { statement?: string } | undefined)?.statement ?? title;
  };
  // A step of another part is named with its part.
  const named = (id: string) => {
    const step = all.get(id);
    if (!step) return [];
    const other = planOn(plans, step.under)?.name ?? "";
    return [step.under === plan.of ? step.name : `${step.name} (of “${other}”)`];
  };
  return judge({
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
      after: step.after.flatMap(named),
      fresh: step.state === "draft",
    })),
  });
}

// What a session is told once when the check found something in the plan it proposes.
export function planSentBack(plan: Plan, notes: readonly StepNote[]): string {
  const names = new Map(plan.steps.map((step) => [step.id, step.name]));
  return [
    "Not proposed yet. A check of the plan found:",
    ...notes.map((each) => `- ${each.step} “${names.get(each.step) ?? ""}”: ${each.text}`),
    "Fix what you agree with, with step-edit, step-drop, and step, and leave what you find wrong. Then propose the plan again. What the check still finds then is a problem you did not fix: the plan waits for the author whatever she chose, and she sees each finding on its row.",
  ].join("\n");
}
