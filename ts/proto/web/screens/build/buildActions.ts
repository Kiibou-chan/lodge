import type { BuildView } from "../../../shared/build.ts";
import type { Step } from "../../../shared/plans.ts";

export function buildActions(
  view: Pick<BuildView, "run" | "outcome" | "waiting">,
  latest: string | null,
  state: Step["state"] | undefined,
  look: boolean,
) {
  const current = latest === view.run;
  return {
    answer: current && state === "asks" && view.outcome === "asks",
    sendBack: current && view.outcome !== "asks",
    accept: current && look && view.waiting.length === 0,
  };
}
