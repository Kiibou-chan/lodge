import { buildingOf } from "../../../shared/building.ts";
import type { Plan, Planning, Step } from "../../../shared/plans.ts";
import { runOf } from "../../../shared/run.ts";
import { buildChip } from "../building/chip.ts";
import { taskName } from "../run/words.ts";

// The chip of a step that waits for the shape of the code.
export const SHAPE_CHIP = { text: "Waits for the shape of the code", done: true } as const;

// How a step stands, as its chip says it, with the chip's tone.
export const STEP_WORDS: Readonly<
  Record<Step["state"], { readonly text: string; readonly tone?: string; readonly done?: true }>
> = {
  draft: { text: "Proposed", tone: "start" },
  planning: { text: "Being planned", tone: "start" },
  waits: { text: "Waits for earlier steps", done: true },
  ready: { text: "Ready to build" },
  building: { text: "Building", tone: "go" },
  asks: { text: "The builder asks", tone: "question" },
  look: { text: "Built, waits for a look", tone: "question" },
  built: { text: "Built", done: true },
};

// What still holds back a row that comes after one in this state; nothing once it is built.
const HOLDS: Readonly<Partial<Record<Step["state"], string>>> = {
  draft: "not accepted yet",
  planning: "not planned yet",
  waits: "not built yet",
  ready: "not built yet",
  building: "being built",
  asks: "needs your answer",
  look: "waiting for your look",
};
// A row as another row names it: by its number and name, with its plan where that is another one,
// and with what still holds it back.
export function namedIn(plans: readonly Plan[], under: string, id: string) {
  for (const plan of plans) {
    const at = plan.steps.findIndex((step) => step.id === id);
    const step = plan.steps[at];
    if (step)
      return {
        id,
        text: plan.of === under ? `${at + 1} ${step.name}` : `${step.name} (${plan.name})`,
        holds: HOLDS[step.state] ?? null,
      };
  }
  return null;
}

// A plan with the plans of the subparts under it, at any depth; a part's earlier rounds are not
// under it.
function within(plans: readonly Plan[], plan: Plan): readonly Plan[] {
  const inside = [plan];
  for (const each of plans)
    if (inside.some((above) => above.steps.some((step) => step.id === each.of))) inside.push(each);
  return inside;
}
// The steps that builders build under a plan, at any depth.
export const builtSteps = (plans: readonly Plan[], plan: Plan): readonly Step[] =>
  within(plans, plan).flatMap((each) => each.steps.filter((step) => !step.sub));

// How far a part's plan is, in a few words, with the tone of a chip that says it.
export function planWords(
  planning: Planning,
  plan: Plan,
  passed: ReadonlySet<string> = new Set(),
): { text: string; tone?: string } {
  const run = runOf(planning, plan.part);
  const steps = builtSteps(planning.plans, plan);
  const built = steps.filter((step) => step.state === "built").length;
  const going = steps.filter((step) => step.state !== "draft").length;
  if (plan.state === "built") return { text: "Built" };
  // A finished plan with nothing left to plan is read as the build of it.
  if (run?.next == null && plan.state === "building")
    return buildChip(buildingOf(planning, plan.of, passed));
  if (run?.next?.state === "waits")
    return { text: `Waits for you: ${taskName(run.next)}`, tone: "start" };
  if (run?.paused && run.next !== null) return { text: "Planning paused" };
  // A step that waits for her look is built, and says so beside the count.
  const looks = steps.filter((step) => step.state === "look").length;
  if (run && run.next !== null && built + looks === 0) return { text: "Being planned" };
  if (looks === 0) return { text: `${built} of ${going} steps built` };
  return {
    text: `${built + looks} of ${going} steps built, ${looks} ${looks === 1 ? "waits" : "wait"} for your look`,
    tone: "question",
  };
}
