import { ConfirmGo } from "./ConfirmGo.tsx";
import type { Card } from "./cards.ts";
import { STAGE_NOUNS } from "./cards.ts";

interface Props {
  readonly project: string;
  readonly card: Card | undefined;
  readonly onChanged: () => void;
}
// How the stage of a page stands, as a chip for the head, and below it the author's Confirm where
// the session approved the stage and she has not confirmed it.
export function StageChip({ card }: { readonly card: Card | undefined }) {
  if (!card) return null;
  return (
    <span class="step-chip" data-tone={card.state === "waits" ? "start" : undefined}>
      {card.words}
    </span>
  );
}
export function StageConfirm({ project, card, onChanged }: Props) {
  if (card?.state !== "session" || !card.go) return null;
  return (
    <p class="stage-confirm">
      <span>The session approved the {STAGE_NOUNS[card.step]}.</span>
      <ConfirmGo project={project} proposal={card.go.proposal} onChanged={onChanged} />
    </p>
  );
}
