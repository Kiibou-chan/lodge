import { Link } from "wouter-preact";
import { answerProposal } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import type { Proposed } from "../chat/view.ts";
import { PLAN_DECLINE, TURN_RUNS } from "../run/words.ts";
import { WAIT_HEAD } from "./carried.ts";
import { waitHeading } from "./words.ts";

interface Props {
  readonly project: string;
  readonly proposal: Proposed;
  // The level of the plan's run that the proposal answers.
  readonly level: "contract" | "plan" | "shape";
  // Whether it waits for the answers to open points first.
  readonly held: boolean;
  // The plan's chat, where she can talk about it.
  readonly chatHref: string;
  // Where the banner shows it: the proposal's one line, and the page of its stage.
  readonly banner?: {
    readonly text: string;
    readonly openHref: string;
    readonly openWords: string;
  };
  readonly onChanged: () => void;
}
// The head of the box at the top of a plan's page where a proposal waits: what waits, her go and,
// where the proposal's card offers one, the decline, or why she cannot answer yet. It stays in
// view while the page scrolls, so that the answer is at hand while she reads the proposal.
export function WaitGo({ project, proposal, level, held, chatHref, banner, onChanged }: Props) {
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
      ? "Answer the open points first, then approve."
      : null;
  return (
    <div class="plan-wait plan-wait-head" id={WAIT_HEAD} data-tone="question">
      <div class="plan-wait-text">
        <h2 class="plan-wait-title">{waitHeading(level)}</h2>
        {banner && <p>{banner.text}</p>}
      </div>
      <span class="button-row">
        {blocked === null && (
          <Button variant="primary" disabled={action.pending} onClick={() => void answer(true)}>
            Approve
          </Button>
        )}
        {blocked === null && decline && (
          <Button disabled={action.pending} onClick={() => void answer(false)}>
            {decline}
          </Button>
        )}
        {banner && (
          <Link class="btn btn-plain" href={banner.openHref}>
            {banner.openWords}
          </Link>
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
