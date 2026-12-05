// The fixed checks of every stage of a rework: the contracts of the features that are on the
// roadmap or set aside for later, each with its part's name. The server and the page both read
// them from here.
import type { ContractLine } from "./planCalls.ts";
import type { Planning } from "./plans.ts";
import { FEATURES } from "./roadmapCalls.ts";

export interface FixedCheck {
  readonly id: string;
  readonly name: string;
  readonly lines: readonly ContractLine[];
}

export const fixedChecks = (planning: Planning): readonly FixedCheck[] =>
  planning.roadmaps
    .parts(FEATURES)
    .filter((part) => part.state === "on" || part.state === "later")
    .flatMap((part) => {
      const lines = planning.contracts.get(part.id)?.lines ?? [];
      return lines.length > 0
        ? [{ id: part.id, name: planning.names.get(part.id) ?? "", lines }]
        : [];
    });
