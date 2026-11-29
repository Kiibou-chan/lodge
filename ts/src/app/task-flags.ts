import { type Flag, flagsOf, type StepPosition } from "#core";
import { NotFound } from "./errors.ts";
import type { Clock } from "./ports.ts";
import type { Runs } from "./runs.ts";
import type { StepRunDeps } from "./step-runs.ts";
import type { Tasks } from "./tasks.ts";
import { stampOf } from "./time.ts";

export interface TaskFlags {
  readonly task: string;
  readonly flags: readonly Flag[];
}
// Flags are computed on read, using the project's current workflow and silent time.
export async function taskFlags(
  deps: {
    readonly tasks: Pick<Tasks, "tasks">;
    readonly runs: Pick<Runs, "runs" | "history">;
    readonly clock: Clock;
    readonly workflow?: StepRunDeps["workflow"];
  },
  project: string,
  id: string | null = null,
): Promise<readonly TaskFlags[]> {
  const tasks = await deps.tasks.tasks(project);
  if (id !== null && !tasks.some((t) => t.id === id)) throw new NotFound(`no task named ${id}`);
  const runs = await deps.runs.runs(project);
  const now = stampOf(deps.clock.now());
  const silentAfter = deps.workflow ? (await deps.workflow.settings.of(project)).silentAfter : 30;
  return Promise.all(
    tasks
      .filter((t) => id === null || t.id === id)
      .map(async (task) => {
        const position: StepPosition = (await deps.workflow?.positions.of(project, task.id)) ?? {
          task: task.id,
          kind: task.kind,
          step: "",
          entry: 0,
          entries: {},
          since: task.created,
        };
        const flow = await deps.workflow?.workflows.current(project, task.kind);
        const steps = flow?.workflow.steps ?? [];
        const passTargets = new Set(steps.map((s) => s.onPass));
        const fixSteps = new Set(
          steps.flatMap((s, i) => {
            const target = steps.findIndex((t) => t.name === s.onFail);
            return s.onFail !== null && target > i && !passTargets.has(s.onFail) ? [s.onFail] : [];
          }),
        );
        const history = await deps.runs.history(project, task.id);
        const last = new Map<string, string>();
        for (const event of history) last.set(event.run, event.at);
        const live = runs
          .filter((r) => r.task === task.id && r.ended === null)
          .map((r) => ({ run: r.id, last: last.get(r.id) ?? r.heartbeat ?? r.started }));
        return { task: task.id, flags: flagsOf(position, fixSteps, live, now, silentAfter) };
      }),
  );
}
