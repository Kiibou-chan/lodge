import type { BuildView } from "../../../shared/build.ts";
import { OnPageLink } from "../../parts/OnPageLink.tsx";
import { waitingAt } from "./boxPlaces.ts";

const WORDS = "Waits for you";

// The mark on a choice or a finding that waits for the author. The box at the top lists what waits
// unless the builder runs or asks, and there the mark is a link to the thing in the box.
export function WaitsMark({ view, id }: { readonly view: BuildView; readonly id: string }) {
  const listed = view.outcome !== "running" && view.outcome !== "asks";
  return (
    <span class="step-chip" data-tone="question">
      {listed ? <OnPageLink to={waitingAt(id)}>{WORDS}</OnPageLink> : WORDS}
    </span>
  );
}
