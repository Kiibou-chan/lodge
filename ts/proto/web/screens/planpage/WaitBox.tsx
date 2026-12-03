import { Link } from "wouter-preact";
import type { Plan } from "../../../shared/plans.ts";
import { stopTurn } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Working } from "../../parts/chat/Entry.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { planningPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { useNow } from "../../parts/useNow.ts";
import type { ChatView } from "../chat/view.ts";
import { carriedBy, WAIT_BOX } from "./carried.ts";
import { WaitGo } from "./WaitGo.tsx";

const TICK_MS = 1000;

interface Props {
  readonly chat: ChatView;
  readonly plan: Plan;
  readonly onChanged: () => void;
}
// The one box at the top of a plan's page: while a turn runs in the plan's chat, what the session
// is doing; and what waits for the author, each with what she can do; nothing where nothing
// runs or waits. The proposal's go is here, and its card in the chat points here.
export function WaitBox({ chat, plan, onChanged }: Props) {
  const now = useNow(TICK_MS);
  const action = useAction("The session was not stopped");
  const { project } = chat;
  const chatHref = planningPath(project, plan.of);
  const carried = carriedBy(chat, plan.of);
  const asked = chat.points.filter((point) => point.state === "open" && !point.waits).length;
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
  if (!carried && asked === 0 && yours.length === 0) return null;
  return (
    <div class="plan-wait" id={WAIT_BOX} data-tone="question">
      {go}
      {asked > 0 && (
        <p class="plan-wait-item">
          {count(asked, "open point")} {asked === 1 ? "waits" : "wait"} for your answer.{" "}
          <Link href={chatHref}>Answer in the planning chat</Link>
        </p>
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
