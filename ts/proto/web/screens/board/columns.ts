import type { Step, Task, TaskGroup, TaskView } from "../../api/tasks.ts";

export const DONE = "done";
// The one column before done in a project that follows no workflow.
const OPEN = "open";

// The board's columns: the steps of the plan workflow in order, a step only the task workflow has
// after the step it follows there, and done last.
export function columnsOf(plan: readonly Step[], task: readonly Step[]): readonly string[] {
  const names = plan.map((step) => step.name);
  task.forEach((step, at) => {
    if (names.includes(step.name)) return;
    const before = task[at - 1]?.name;
    names.splice(before ? names.indexOf(before) + 1 : 0, 0, step.name);
  });
  return [...(names.length > 0 ? names : [OPEN]), DONE];
}

export type Views = ReadonlyMap<string, TaskView>;

// The column a task stands in.
export const columnOf = (task: Task, views: Views): string =>
  task.state === "done" ? DONE : (views.get(task.id)?.workflow?.position.step ?? OPEN);

// Each column's cards: the plans and the tasks with no plan, longest at the step first.
export function placed(
  columns: readonly string[],
  groups: readonly TaskGroup[],
  views: Views,
): ReadonlyMap<string, readonly TaskGroup[]> {
  const since = (group: TaskGroup) => views.get(group.task.id)?.workflow?.position.since ?? "";
  const sorted = [...groups].sort((a, b) => since(a).localeCompare(since(b)));
  return new Map(
    columns.map((column) => [
      column,
      sorted.filter((group) => columnOf(group.task, views) === column),
    ]),
  );
}
