// The proposals of a plan's gates that a later proposal replaced: one of the same operation and
// value in the same chat. A reader that finds one still open takes it as withdrawn, so that
// nobody answers a proposal whose text is no longer the plan's.
import { isCall, type Listed } from "./planCalls.ts";

const GATES: readonly string[] = ["contract", "plan", "shape"];

export function supersededProposals(events: readonly Listed[]): ReadonlySet<string> {
  const last = new Map<string, string>();
  const replaced = new Set<string>();
  for (const event of events) {
    if (!isCall(event, "propose") || !GATES.includes(event.operation)) continue;
    const key = JSON.stringify([event.thread ?? null, event.operation, event.value]);
    const earlier = last.get(key);
    if (earlier !== undefined) replaced.add(earlier);
    last.set(key, event.id);
  }
  return replaced;
}
