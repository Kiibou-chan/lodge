import type { PlanStep } from "../../../shared/planSteps.ts";
import { type Card, STAGE_NOUNS } from "./cards.ts";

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
          text: `The session approved the ${noun}.`,
        },
      ];
    return [];
  });
}
