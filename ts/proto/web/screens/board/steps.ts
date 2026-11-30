import type { Step, Task, TaskView } from "../../api/tasks.ts";

export const DONE = "done";
// The one step before done in a project that follows no workflow.
const OPEN = "open";

// The steps a project's tasks can be at: those of the plan workflow in order, a step only the
// task workflow has after the step it follows there, and done last.
export function stepsOf(plan: readonly Step[], task: readonly Step[]): readonly string[] {
  const names = plan.map((step) => step.name);
  task.forEach((step, at) => {
    if (names.includes(step.name)) return;
    const before = task[at - 1]?.name;
    names.splice(before ? names.indexOf(before) + 1 : 0, 0, step.name);
  });
  return [...(names.length > 0 ? names : [OPEN]), DONE];
}

export type Views = ReadonlyMap<string, TaskView>;

// The step a task stands at.
export const stepOf = (task: Task, views: Views): string =>
  task.state === "done" ? DONE : (views.get(task.id)?.workflow?.position.step ?? OPEN);
