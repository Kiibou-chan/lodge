import type { Plan, Step } from "../../../shared/plans.ts";

// How a step stands, as its chip says it, with the chip's tone.
export const STEP_WORDS: Readonly<
  Record<Step["state"], { readonly text: string; readonly tone?: string; readonly done?: true }>
> = {
  draft: { text: "Proposed", tone: "start" },
  waits: { text: "Waits for earlier steps", done: true },
  ready: { text: "Ready to build" },
  building: { text: "Building", tone: "go" },
  asks: { text: "Needs your answer", tone: "question" },
  look: { text: "Built, waiting for your look", tone: "question" },
  built: { text: "Built", done: true },
};

// What still holds back a step that comes after one in this state; nothing once it is built.
const HOLDS: Readonly<Partial<Record<Step["state"], string>>> = {
  draft: "not accepted yet",
  waits: "not built yet",
  ready: "not built yet",
  building: "being built",
  asks: "needs your answer",
  look: "waiting for your look",
};
// A step as another step names it: by its name, with its part where that is another one, and
// with what still holds it back.
export function namedIn(plans: readonly Plan[], part: string, id: string) {
  for (const plan of plans) {
    const at = plan.steps.findIndex((step) => step.id === id);
    const step = plan.steps[at];
    if (step)
      return {
        id,
        text: plan.part === part ? `${at + 1} ${step.name}` : `${step.name} (${plan.partName})`,
        holds: HOLDS[step.state] ?? null,
      };
  }
  return null;
}

// How far a plan is, in a few words.
export function planWords(plan: Plan): string {
  const built = plan.steps.filter((step) => step.state === "built").length;
  const going = plan.steps.filter((step) => step.state !== "draft").length;
  switch (plan.state) {
    case "planning":
      return "Being planned";
    case "proposed":
      return "Plan waiting for your answer";
    case "built":
      return "Built";
    default:
      return `${built} of ${going} steps built`;
  }
}
