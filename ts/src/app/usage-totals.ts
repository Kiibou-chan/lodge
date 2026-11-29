import { type TokenCounts, type UsageTotal, usageTotals } from "#core";
import { NotFound } from "./errors.ts";
import type { Runs } from "./runs.ts";
import type { Tasks } from "./tasks.ts";

// Sum models before the core computes deltas, keeping one series per run and Claude session.
export async function taskUsage(
  deps: { readonly tasks: Pick<Tasks, "tasks">; readonly runs: Pick<Runs, "history"> },
  project: string,
  task: string,
): Promise<readonly UsageTotal[]> {
  if (!(await deps.tasks.tasks(project)).some((t) => t.id === task))
    throw new NotFound(`no task named ${task}`);
  const events = await deps.runs.history(project, task);
  const deltas = events
    .filter((e) => e.change === "usage")
    .map((e) => {
      const total: TokenCounts | null =
        e.usage === "unknown" || e.usage === null
          ? null
          : Object.values(e.usage).reduce(
              (a, b) => ({
                input: a.input + b.input,
                output: a.output + b.output,
                cacheRead: a.cacheRead + b.cacheRead,
                cacheWrite: a.cacheWrite + b.cacheWrite,
              }),
              { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
            );
      return {
        run: e.run,
        claudeSession: e.claudeSession ?? "",
        seq: e.seq,
        step: e.step,
        entry: e.entry,
        total,
      };
    });
  if (deltas.length === 0) return [];
  const first = deltas.find((d) => d.step !== null && d.entry !== null);
  return usageTotals(deltas, { step: first?.step ?? "", entry: first?.entry ?? 0 });
}
