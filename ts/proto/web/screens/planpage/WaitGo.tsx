import { Link } from "wouter-preact";
import { answerProposal } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import type { Proposed } from "../chat/view.ts";
import { MUST_WORDS, PLAN_DECLINE, TURN_RUNS } from "../run/words.ts";

interface Props {
  readonly project: string;
  readonly proposal: Proposed;
  // Whether it waits for the answers to open points first.
  readonly held: boolean;
  // The plan's chat, where she can talk about it.
  readonly chatHref: string;
  readonly onChanged: () => void;
}
// A proposal in the box at the top of a plan's page, with her go and, where the proposal's card
// offers one, the decline; or why she cannot answer it yet.
export function WaitGo({ project, proposal, held, chatHref, onChanged }: Props) {
  const action = useAction("Your answer was not saved");
  const answer = (yes: boolean) =>
    action.run(async () => {
      await answerProposal(project, proposal.id, yes);
      onChanged();
    });
  const decline = proposal.operation === "plan" ? PLAN_DECLINE : null;
  const blocked = proposal.running
    ? TURN_RUNS
    : held
      ? "Answer the open points first, then give the go."
      : null;
  return (
    <div class="plan-wait-item">
      {proposal.must && <span class="label gate-must">{MUST_WORDS[proposal.must]}</span>}
      <p>
        <strong>{proposal.title}</strong> waits for your go.
      </p>
      {proposal.text !== "" && <p>{proposal.text}</p>}
      <span class="button-row">
        {blocked === null && (
          <Button variant="primary" disabled={action.pending} onClick={() => void answer(true)}>
            Give the go
          </Button>
        )}
        {blocked === null && decline && (
          <Button disabled={action.pending} onClick={() => void answer(false)}>
            {decline}
          </Button>
        )}
        <Link class="btn btn-plain" href={`${chatHref}#${proposal.id}`}>
          Talk about it in the chat
        </Link>
      </span>
      {blocked && <p class="meta">{blocked}</p>}
      <Failure of={action} />
    </div>
  );
}
