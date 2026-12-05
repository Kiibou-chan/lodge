import { Link } from "wouter-preact";
import { PLAN_STEPS, type PlanStep } from "../../../shared/planSteps.ts";
import { stepPagePath } from "../../parts/taskPaths.ts";

// What each step's chat is called.
export const CHAT_NAMES: Readonly<Record<PlanStep, string>> = {
  contract: "Contract chat",
  plan: "Steps chat",
  shape: "Shape chat",
};

interface Props {
  readonly project: string;
  readonly of: string;
  // The step whose chat is shown; the links go to the other two, or to all three on a page that
  // has none.
  readonly here?: PlanStep;
}
// Links in a step chat's head to the chats of the plan's other two steps.
export function StepChatLinks({ project, of, here }: Props) {
  return (
    <nav class="step-chat-links" aria-label="Other chats of this plan">
      {PLAN_STEPS.filter((step) => step !== here).map((step) => (
        <Link key={step} href={stepPagePath(project, of, step)}>
          {CHAT_NAMES[step]}
        </Link>
      ))}
    </nav>
  );
}
