import type { Traced, TracedOf } from "../../api/debug.ts";

interface Placed {
  readonly id: string;
  readonly at: string;
}
export interface DebugPlaces {
  // The entries that happened before each of the chat's blocks and after the block before it.
  readonly before: ReadonlyMap<string, readonly Traced[]>;
  // The entries since the chat's last block.
  readonly after: readonly Traced[];
  // The answer to each call, by the call's ID; a call shows its answer itself.
  readonly results: ReadonlyMap<string, TracedOf<"result">>;
}

// Puts what the models did between the chat's blocks, by when each thing happened.
export function placeDebug(blocks: readonly Placed[], entries: readonly Traced[]): DebugPlaces {
  const results = new Map<string, TracedOf<"result">>();
  const shown: Traced[] = [];
  for (const entry of entries)
    if (entry.kind === "result") results.set(entry.id, entry);
    else shown.push(entry);
  const before = new Map<string, readonly Traced[]>();
  let at = 0;
  for (const block of blocks) {
    const from = at;
    while (at < shown.length && (shown[at]?.at ?? "") < block.at) at += 1;
    if (at > from) before.set(block.id, shown.slice(from, at));
  }
  return { before, after: shown.slice(at), results };
}
