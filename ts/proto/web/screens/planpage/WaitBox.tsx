import type { Plan } from "../../../shared/plans.ts";
import type { Building } from "../../api/builds.ts";
import { stopTurn } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Working } from "../../parts/chat/Entry.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useNow } from "../../parts/useNow.ts";
import { PointsForm } from "../chat/PointsForm.tsx";
import type { ChatView } from "../chat/view.ts";
import { WAIT_BOX } from "./carried.ts";
import { readyToStart, WaitBuild } from "./WaitBuild.tsx";

const TICK_MS = 1000;

interface Props {
  readonly chat: ChatView;
  readonly plan: Plan;
  readonly building: Building | null;
  readonly onChanged: () => void;
}
// The one box at the top of a plan's page: while a turn runs in the plan's chat, what the session
// is doing; and the open points with their answers, the start of the building, and the rows
// that wait for her; nothing where nothing runs or waits. A proposal's go is in the section it
// is for.
export function WaitBox({ chat, plan, building, onChanged }: Props) {
  const now = useNow(TICK_MS);
  const action = useAction("The session was not stopped");
  const { project } = chat;
  const open = chat.points.filter((point) => point.state === "open" && !point.waits);
  const asked = open.length;
  if (chat.state === "working")
    return (
      <div class="plan-wait" id={WAIT_BOX} data-tone="go">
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
  const ready = readyToStart(chat.planning, plan, building);
  if (asked === 0 && ready === 0 && yours.length === 0) return null;
  return (
    <div class="plan-wait" id={WAIT_BOX} data-tone="question">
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
      {ready > 0 && building && (
        <WaitBuild
          project={project}
          ready={ready}
          building={building}
          held={chat.planning.heldBy(plan.part)}
          onChanged={onChanged}
        />
      )}
      {yours.length > 0 && (
        <p class="plan-wait-item">
          {count(yours.length, "row")} {yours.length === 1 ? "waits" : "wait"} for your look or
          answer. <a href="#plan-rows">Show the rows</a>
        </p>
      )}
    </div>
  );
}
