import type { Problem, Thread } from "./model.ts";
import { parseThread } from "./threads.ts";

// The work-item threads that parse, by ID, and a problem for each stored text that does not.
export function parseWorkThreads(
  rows: Iterable<{ readonly id: string; readonly text: string }>,
  people: ReadonlySet<string>,
): { readonly threads: ReadonlyMap<string, Thread>; readonly problems: readonly Problem[] } {
  const threads = new Map<string, Thread>(),
    problems: Problem[] = [];
  for (const { id, text } of rows) {
    const thread = parseThread(`work thread ${id}`, text, people, "work items");
    if (thread.kind === "problem") problems.push(thread);
    else threads.set(id, thread);
  }
  return { threads, problems };
}
