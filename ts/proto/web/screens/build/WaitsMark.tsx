import type { BuildView } from "../../../shared/build.ts";
import { OnPageLink } from "../../parts/OnPageLink.tsx";
import { waitingAt } from "./boxPlaces.ts";

const WORDS = "Waits for you at the top of the page";

interface Props {
  readonly view: BuildView;
  readonly id: string;
}
// The words that a choice or a finding waits for the author. The box at the top lists what waits
// unless the builder runs or asks, and there the words are a link to the thing in the box.
export function WaitsLink({ view, id }: Props) {
  const listed = view.outcome !== "running" && view.outcome !== "asks";
  return listed ? <OnPageLink to={waitingAt(id)}>{WORDS}</OnPageLink> : WORDS;
}

// The same words as a chip, for a card.
export function WaitsMark(props: Props) {
  return (
    <span class="step-chip" data-tone="question">
      <WaitsLink {...props} />
    </span>
  );
}
