import { AsyncLocalStorage } from "node:async_hooks";
import type { DebugKeep } from "./keep.ts";
import { debugProject, debugRules } from "./name.ts";
import type { Noted, Traced } from "./types.ts";

// What the models did for each chat, for the person who looks into how a turn went: the desk
// notes each step as it happens and reads them back from one on.
export function debugDesk(keep: DebugKeep, now: () => string = () => new Date().toISOString()) {
  const traces = new Map<string, Promise<Traced[]>>();
  const of = (project: string) => {
    const trace = traces.get(project) ?? keep.of(project);
    traces.set(project, trace);
    return trace;
  };
  // The project whose chat an operation is about, for a check that is only handed a question.
  const about = new AsyncLocalStorage<string>();
  // Writes follow one another, so that a file's lines stand in the order things happened.
  let written: Promise<unknown> = Promise.resolve();
  const note = (project: string, noted: Noted) => {
    const { instructions, ...rest } = { instructions: null, ...noted };
    const entry = { ...rest, at: now() } as Traced;
    written = written
      .then(async () => {
        if (noted.kind === "turn" && instructions !== null)
          await keep.saveRules(noted.rules, instructions);
        (await of(project)).push(entry);
        await keep.add(project, entry);
      })
      .catch((error: unknown) => console.error("debug view:", error));
  };
  return {
    note,
    // Notes something for the project of the operation that runs; nothing outside one.
    noteHere(noted: Noted) {
      const project = about.getStore();
      if (project !== undefined) note(project, noted);
    },
    // The project of the operation that runs; null outside one.
    here: (): string | null => about.getStore() ?? null,
    // Runs an operation as one about a project's chat.
    within: <T>(project: string | null, run: () => T): T =>
      project === null ? run() : about.run(project, run),
    async moved(from: string, to: string) {
      await written;
      const trace = traces.get(from);
      traces.delete(from);
      if (trace) traces.set(to, trace);
      await keep.move(from, to);
    },
    async answer(operation: string, body: Record<string, unknown>): Promise<unknown> {
      if (operation === "debug-rules") return { text: await keep.rules(debugRules(body["rules"])) };
      if (operation !== "debug-read") return undefined;
      const from = typeof body["from"] === "number" ? body["from"] : 0;
      const trace = await of(debugProject(body["project"]));
      return { entries: trace.slice(from), next: trace.length };
    },
  };
}
