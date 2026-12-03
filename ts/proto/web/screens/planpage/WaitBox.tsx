import { Link } from "wouter-preact";
import type { Plan } from "../../../shared/plans.ts";
import { runOf } from "../../../shared/run.ts";
import { answerProposal, stopTurn } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Working } from "../../parts/chat/Entry.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { planningPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { useNow } from "../../parts/useNow.ts";
import type { ChatView } from "../chat/view.ts";
import { MUST_WORDS } from "../run/words.ts";

const TICK_MS = 1000;

interface Props {
  readonly chat: ChatView;
  readonly plan: Plan;
  readonly onChanged: () => void;
}
// The one box at the top of a plan's page: while a turn runs in the plan's chat, what the session
// is doing; otherwise what waits for the author, each with what she can do; nothing where
// nothing waits.
export function WaitBox({ chat, plan, onChanged }: Props) {
  const now = useNow(TICK_MS);
  const action = useAction("Your answer was not saved");
  const { project } = chat;
  const chatHref = planningPath(project, plan.of);
  if (chat.state === "working")
    return (
      <div class="plan-wait" data-tone="go">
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
  const task = runOf(chat.planning, plan.of)?.tasks.find((each) => each.state === "waits");
  const proposal = chat.items.find(
    (item) => item.kind === "action" && item.id === task?.proposal && item.state === "asks",
  );
  const asked = chat.points.filter((point) => point.state === "open" && !point.waits).length;
  const yours = plan.steps.filter((step) => step.state === "look" || step.state === "asks");
  if (!proposal && asked === 0 && yours.length === 0) return null;
  // A contract waits for the answers to the points asked about the part, as its card in the chat
  // does.
  const held = task?.level === "contract" && asked > 0;
  return (
    <div class="plan-wait" data-tone="question">
      {proposal?.kind === "action" && (
        <div class="plan-wait-item">
          {proposal.must && <span class="label gate-must">{MUST_WORDS[proposal.must]}</span>}
          <p>
            <strong>{proposal.title}</strong> waits for your go.
          </p>
          {proposal.text !== "" && <p>{proposal.text}</p>}
          <span class="button-row">
            {!held && (
              <Button
                variant="primary"
                disabled={action.pending}
                onClick={() =>
                  void action.run(async () => {
                    await answerProposal(project, proposal.id, true);
                    onChanged();
                  })
                }
              >
                Give the go
              </Button>
            )}
            <Link class="btn btn-plain" href={`${chatHref}#${proposal.id}`}>
              Talk about it in the chat
            </Link>
          </span>
          {held && <p class="meta">Answer the open points first, then give the go.</p>}
          <Failure of={action} />
        </div>
      )}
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
