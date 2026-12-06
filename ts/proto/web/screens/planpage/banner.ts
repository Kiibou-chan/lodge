import type { PlanStep } from "../../../shared/planSteps.ts";
import type { ChatView, Proposed } from "../chat/view.ts";
import { type Card, NAMES, STAGE_NOUNS } from "./cards.ts";

// One line of the banner at the top of a plan's page, for what waits for the author.
export type BannerLine =
  | {
      // A proposal waits for her answer.
      readonly kind: "answer";
      readonly step: PlanStep;
      readonly proposal: string;
      readonly text: string;
    }
  | {
      // The session approved a stage and she has not confirmed it.
      readonly kind: "confirm";
      readonly step: PlanStep;
      readonly proposal: string;
      readonly text: string;
    };

// The lines of the banner, in the order of the stages; none where nothing waits.
export function bannerOf(cards: readonly Card[]): readonly BannerLine[] {
  return cards.flatMap((card): readonly BannerLine[] => {
    const noun = STAGE_NOUNS[card.step];
    if (card.state === "waits" && card.proposal !== null)
      return [
        {
          kind: "answer",
          step: card.step,
          proposal: card.proposal,
          text: `The ${noun} waits for your answer.`,
        },
      ];
    if (card.state === "session" && card.go)
      return [
        {
          kind: "confirm",
          step: card.step,
          proposal: card.go.proposal,
          text: `${NAMES[card.step]} approved by the session.`,
        },
      ];
    return [];
  });
}

// The proposal an answer line stands for, where the chat holds it and asks for her answer; null
// where it does not yet.
export function answerable(
  items: ChatView["items"],
  line: Extract<BannerLine, { kind: "answer" }>,
): Proposed | null {
  return (
    items.find(
      (item): item is Proposed =>
        item.kind === "action" && item.id === line.proposal && item.state === "asks",
    ) ?? null
  );
}
