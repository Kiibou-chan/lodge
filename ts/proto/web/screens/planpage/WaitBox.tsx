import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";
import type { Plan } from "../../../shared/plans.ts";
import { stopTurn } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Working } from "../../parts/chat/Entry.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { stepPagePath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { useNow } from "../../parts/useNow.ts";
import { PointsForm } from "../chat/PointsForm.tsx";
import type { ChatView } from "../chat/view.ts";
import { WAIT_BOX } from "./carried.ts";

const TICK_MS = 1000;

interface Props {
  readonly chat: ChatView;
  readonly plan: Plan;
  readonly onChanged: () => void;
  // What the box says of the proposal that waits, whose head with the go stands above it.
  readonly detail?: ComponentChildren;
}
// The one box at the top of a plan's page: while a turn runs in the plan's chat, what the session
// is doing; and the open points with their answers, the start of the building, and the steps
// that wait for her; nothing where nothing runs or waits. A proposal's go is in the head above.
export function WaitBox({ chat, plan, onChanged, detail = null }: Props) {
  const now = useNow(TICK_MS);
  const action = useAction("The session was not stopped");
  const { project } = chat;
  const open = chat.points.filter((point) => point.state === "open" && !point.waits);
  const asked = open.length;
  if (chat.state === "working")
    return (
      <div class="plan-wait" id={WAIT_BOX} data-tone="go">
        {detail !== null && <div class="plan-wait-item">{detail}</div>}
        <Working text={chat.status} since={chat.turn?.since} now={now} />
        <Button
          disabled={action.pending}
          onClick={() =>
            void action.run(async () => {
              await stopTurn(project, plan.of);
              onChanged();
            })
          }
        >
          Stop
        </Button>
        <Failure of={action} />
      </div>
    );
  const yours = plan.steps.filter((step) => step.state === "look" || step.state === "asks");
  if (asked === 0 && yours.length === 0 && detail === null) return null;
  return (
    <div class="plan-wait" id={WAIT_BOX} data-tone="question">
      {detail !== null && <div class="plan-wait-item">{detail}</div>}
      {asked > 0 && (
        <div class="plan-wait-item">
          <PointsForm
            project={project}
            points={open}
            parts={new Map(chat.roadmap.parts.map((part) => [part.id, part.name]))}
            onChanged={onChanged}
          />
        </div>
      )}
      {yours.length > 0 && (
        <p class="plan-wait-item">
          {count(yours.length, "step")} {yours.length === 1 ? "waits" : "wait"} for your look or
          answer. <Link href={stepPagePath(project, plan.of, "plan")}>Show the steps</Link>
        </p>
      )}
    </div>
  );
}
