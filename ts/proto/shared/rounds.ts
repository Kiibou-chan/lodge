// The rounds of a part: a built part taken up again is planned and built once more, from what is
// built. The server and the page both read the rounds and the changes of a round's contract from
// here.
import type { ContractLine } from "./planCalls.ts";
import type { Step } from "./plans.ts";

// unchanged: the line is in the built contract as it is. changed: it takes the place of the
// built line `before`. new: it was not in the built contract.
export interface LineChange {
  readonly kind: "unchanged" | "changed" | "new";
  readonly before: string | null;
}
export interface Changes {
  // One for each line of the round's contract, in its order.
  readonly lines: readonly LineChange[];
  // The lines of the built contract that the round's contract no longer has.
  readonly removed: readonly ContractLine[];
}
// A round of a part that a later round followed, as it was built.
export interface Round {
  // The round's number, from 1.
  readonly round: number;
  // What the round was for, in the words it was taken up with; empty for the first round.
  readonly text: string;
  readonly lines: readonly ContractLine[];
  // When its last step was built or looked at; null where nothing of it was.
  readonly built: string | null;
  readonly steps: readonly Step[];
}
// What starting a round keeps of the round before it.
export interface Again {
  readonly at: string;
  readonly text: string;
  readonly lines: readonly ContractLine[];
  readonly built: string | null;
}

// How each line of a round's contract stands against the contract as built: a line with the
// text of a built line is unchanged, a line whose `was` names a built line changes that one, and
// any other line is new.
export function lineChanges(
  built: readonly ContractLine[],
  now: readonly ContractLine[],
): Changes {
  const kept = new Set<number>();
  const lines = now.map((line): LineChange => {
    const same = built.findIndex((each, at) => !kept.has(at) && each.text === line.text);
    if (same >= 0) {
      kept.add(same);
      return { kind: "unchanged", before: null };
    }
    const was = line.was === undefined ? -1 : line.was - 1;
    const before = built[was];
    if (before === undefined || kept.has(was)) return { kind: "new", before: null };
    kept.add(was);
    return { kind: "changed", before: before.text };
  });
  return { lines, removed: built.filter((_, at) => !kept.has(at)) };
}

// The earlier rounds of a part, each with its contract as it was built and its rows.
export const earlierRounds = (
  again: readonly Again[],
  rows: readonly Step[],
): readonly Round[] =>
  again.map((each, at) => ({
    round: at + 1,
    text: at === 0 ? "" : (again[at - 1]?.text ?? ""),
    lines: each.lines,
    built: each.built,
    steps: rows.filter((step) => step.round === at + 1),
  }));

// When the last of these rows was built or looked at; null where none was.
export const lastBuilt = (runs: readonly { readonly kind: string; readonly at: string }[]) =>
  runs
    .filter((run) => run.kind === "built" || run.kind === "accepted")
    .map((run) => run.at)
    .sort()
    .at(-1) ?? null;
