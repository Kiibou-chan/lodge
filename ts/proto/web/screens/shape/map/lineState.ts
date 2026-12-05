import type { FolderLine } from "../../../../shared/shapeFolders.ts";
import type { ShapeGraph } from "../../../../shared/shapeMap.ts";
import type { Lit } from "../../../../shared/shapePaths.ts";
import { inStep, type Pick, type StepPick } from "../context.ts";

// Whether a line of the map stands out: a line of the picked name or the picked line, or one that
// serves the contract line picked outside, and whether it belongs to the picked step.
export function lineState(
  graph: ShapeGraph,
  pick: Pick | null,
  lit: Lit | null,
  step: StepPick,
  { lines }: FolderLine,
) {
  const name = pick?.kind === "name" ? pick.key : null;
  return {
    picked:
      lines.some((line) => line.from === name || line.to === name || lit?.lines.has(line.key)) ||
      (pick?.kind === "line" &&
        lines.some((line) => line.from === pick.from && line.to === pick.to)),
    step:
      step !== "all" &&
      lines.some((line) => inStep(step, graph.names.get(line.from)?.step ?? null)),
  };
}
