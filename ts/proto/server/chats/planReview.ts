import { lineMark } from "../../shared/lines.ts";
import type { Need, PlanNote } from "../../shared/planCalls.ts";
import { type Plan, planningOf, stepsOf } from "../../shared/plans.ts";
import type { Seeder } from "../seed/agent.ts";
import type { ChatLog } from "./log.ts";
import type { PlanJudge } from "./planJudge.ts";
import { recordsFor } from "./planning.ts";
import { partOf, recordsOf } from "./roadmap.ts";

// What a model finds about the plan a session is about to propose for a part, from the part's
// line, the statements of its records, and the steps with what each needs and the contract lines
// each works on. Null where the model's answer could not be read.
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
  const WORDS = {
    contract: "the contract of",
    shape: "the shape of the code of",
    built: "built:",
    "built-first": "built before planning:",
  };
  // What a row needs, as words; a row of another plan is named with its plan.
  const needed = ({ on, of }: Need) => {
    const step = all.get(on);
    const name = planning.names.get(on) ?? on;
    const other =
      step && step.under !== plan.of ? ` (of “${planning.names.get(step.under) ?? ""}”)` : "";
    return `${WORDS[of]} "${name}"${other}`;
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
      needs: step.needs.map(needed),
      lines: step.lines.map(({ line, part }) =>
        part === undefined ? lineMark(line) : `${lineMark(line)} (only: ${part})`,
      ),
      fresh: step.state === "draft",
    })),
  });
}

// What a session is told once when the check found something in the plan or the shape of the
// code it proposes.
export function planSentBack(
  plan: Plan,
  notes: readonly PlanNote[],
  level: "plan" | "shape" = "plan",
): string {
  const names = new Map(plan.steps.map((step) => [step.id, step.name]));
  const lines = plan.contract.lines;
  return [
    `Not proposed yet. A check of the ${level === "plan" ? "plan" : "shape of the code"} found:`,
    ...notes.map((each) =>
      "step" in each
        ? `- ${each.step} “${names.get(each.step) ?? ""}”: ${each.text}`
        : "line" in each
          ? `- line ${each.line} of the contract, “${lines[each.line - 1]?.text ?? ""}”: ${each.text}`
          : `- ${each.name === undefined ? `the file ${each.path}` : `${each.name} in ${each.path}`}: ${each.text}`,
    ),
    ...(level === "shape"
      ? [
          "Fix what you agree with.",
          "Write the shape again with shape. Give each thing what it uses, takes, and returns, and each entry the contract lines it serves.",
          'Mark a file that another shape names as "changed". Name in "needs" the shape it comes from, with step-edit or part-edit.',
          "Then propose the shape again. What the check still finds then waits for the author, on the thing it is about.",
        ]
      : [
          "Fix what you agree with, and leave what you find wrong.",
          'Use step-edit, step-drop, and step, and name in "lines" the lines each step works on.',
          "Then propose the plan again. What the check still finds then is a problem you did not fix.",
          "The plan waits for the author whatever the author chose, and the author sees each finding on its step.",
        ]),
  ].join("\n");
}
