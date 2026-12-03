import type { Plan } from "../../../shared/plans.ts";
import type { Building } from "../../api/builds.ts";
import { stopTurn } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Working } from "../../parts/chat/Entry.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { OnPageLink } from "../../parts/OnPageLink.tsx";
import { planningPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { useNow } from "../../parts/useNow.ts";
import { PointsForm } from "../chat/PointsForm.tsx";
import type { ChatView } from "../chat/view.ts";
import { carriedBy, WAIT_BOX } from "./carried.ts";
import { readyToStart, WaitBuild } from "./WaitBuild.tsx";
import { WaitGo } from "./WaitGo.tsx";

const TICK_MS = 1000;

interface Props {
  readonly chat: ChatView;
  readonly plan: Plan;
  readonly building: Building | null;
  readonly onChanged: () => void;
}
// The one box at the top of a plan's page: while a turn runs in the plan's chat, what the session
// is doing; and what waits for the author, each with what she can do; nothing where nothing
// runs or waits. The proposal's go, the open points with their answers, and the start of the
// building are here, and the chat and the page point here.
export function WaitBox({ chat, plan, building, onChanged }: Props) {
  const now = useNow(TICK_MS);
  const action = useAction("The session was not stopped");
  const { project } = chat;
  const chatHref = planningPath(project, plan.of);
  const carried = carriedBy(chat, plan.of);
  const open = chat.points.filter((point) => point.state === "open" && !point.waits);
  const asked = open.length;
  // A contract waits for the answers to the points asked about the part, as its card in the chat
  // does.
  const go = carried && (
    <WaitGo
      project={project}
      proposal={carried.proposal}
      held={carried.task.level === "contract" && asked > 0}
      chatHref={chatHref}
      onChanged={onChanged}
    />
  );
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
        {go}
      </div>
    );
  const yours = plan.steps.filter((step) => step.state === "look" || step.state === "asks");
  const sorting = chat.planning.questions(plan.of).stage === "sorting";
  const ready = readyToStart(chat.planning, plan, building);
  if (!carried && !sorting && asked === 0 && ready === 0 && yours.length === 0) return null;
  return (
    <div class="plan-wait" id={WAIT_BOX} data-tone="question">
      {go}
      {sorting && (
        <p class="plan-wait-item">
          The detail questions wait for you to sort and confirm them.{" "}
          <OnPageLink to="plan-questions">Show the detail questions</OnPageLink>
        </p>
      )}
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
        <WaitBuild project={project} ready={ready} building={building} onChanged={onChanged} />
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
