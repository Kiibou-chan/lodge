// The runs a build's journal keeps already, in the shape of every run: each builder with what
// its run cost, and each judge of a checkpoint. And where each run stands in the project's plans,
// read from every event of the chat, so that what was taken back still has its names.
import type { BuildEntry } from "../../shared/build.ts";
import { isCall } from "../../shared/planCalls.ts";
import type { RunNote } from "../../shared/runCosts.ts";
import type { ChatEvent } from "../chats/types.ts";

type Kept = BuildEntry & { readonly run: string };

// The builder and the judges of each build in a journal.
export function journalRuns(entries: readonly Kept[], events: readonly ChatEvent[]): RunNote[] {
  const builds = new Map(
    events.flatMap((event) => (isCall(event, "build") ? [[event.id, event] as const] : [])),
  );
  const stepOf = new Map<string, string>();
  const modelOf = new Map<string, string>();
  const runs: RunNote[] = [];
  for (const entry of entries) {
    if (entry.kind === "began") {
      stepOf.set(entry.run, entry.step);
      modelOf.set(entry.run, entry.model);
    }
    const step = stepOf.get(entry.run) ?? builds.get(entry.run)?.step ?? null;
    const base = { at: entry.at, plan: null, step, build: entry.run } as const;
    if (entry.kind === "cost") {
      const ran = builds.get(entry.run)?.ran;
      runs.push({
        ...base,
        id: `${entry.run}-builder`,
        kind: "building",
        about: null,
        model: ran?.model ?? modelOf.get(entry.run) ?? null,
        effort: ran?.effort ?? null,
        ...entry.cost,
      });
    } else if (entry.kind === "check" && entry.cost)
      runs.push({
        ...base,
        id: `${entry.run}-${entry.checkpoint}-${entry.check}-${runs.length}`,
        kind: "judging",
        about: entry.check,
        model: entry.cost.ran?.model ?? null,
        effort: entry.cost.ran?.effort ?? null,
        tokens: entry.cost.tokens,
        dollars: entry.cost.dollars,
      });
  }
  return runs;
}

// The parts and rows of a chat as they were named, and the plan each row is in, taken back or not.
export function placesOf(events: readonly ChatEvent[]) {
  const names = new Map<string, string>();
  const under = new Map<string, string>();
  const parts = new Set<string>();
  for (const event of events) {
    if (isCall(event, "part")) {
      names.set(event.id, event.name);
      parts.add(event.id);
    } else if (isCall(event, "step")) {
      names.set(event.id, event.name);
      under.set(event.id, event.under ?? event.part);
    } else if (isCall(event, "part-edit") && event.name !== undefined)
      names.set(event.part, event.name);
    else if (isCall(event, "step-edit") && event.name !== undefined)
      names.set(event.step, event.name);
  }
  // The plan a row or a plan is in, up to its part.
  const above = (of: string): string | null => under.get(of) ?? null;
  const partOf = (of: string): string | null => {
    let at: string | null = of;
    for (let depth = 0; at !== null && depth < 20; depth += 1) {
      if (parts.has(at)) return at;
      at = above(at);
    }
    return null;
  };
  // Whether a plan is `plan` or lies under it.
  const within = (of: string | null, plan: string) => {
    let at = of;
    for (let depth = 0; at !== null && depth < 20; depth += 1) {
      if (at === plan) return true;
      at = above(at);
    }
    return false;
  };
  return { names, above, partOf, within };
}
