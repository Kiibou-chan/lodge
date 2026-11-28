import { isId } from "./ids.ts";

export const TaskKind = { PLAN: "plan", TASK: "task" } as const;
export type TaskKind = (typeof TaskKind)[keyof typeof TaskKind];
export const TaskState = { OPEN: "open", DONE: "done" } as const;
export type TaskState = (typeof TaskState)[keyof typeof TaskState];
export interface Task {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly kind: TaskKind;
  readonly parent: string | null;
  readonly assignee: string | null;
  readonly step: string;
  readonly state: TaskState;
  readonly builtFrom: string | null;
  readonly created: string;
  readonly by: string;
}
export type TaskChange =
  | {
      readonly change: "created";
      readonly id: string;
      readonly title: string;
      readonly text: string;
      readonly kind: TaskKind;
      readonly parent: string | null;
      readonly assignee: string | null;
      readonly step: string;
      readonly builtFrom: string | null;
    }
  | { readonly change: "assigned"; readonly id: string; readonly assignee: string | null }
  | { readonly change: "step"; readonly id: string; readonly step: string }
  | { readonly change: "done"; readonly id: string }
  | { readonly change: "reopened"; readonly id: string; readonly reason: string };
export interface TaskRefusal {
  readonly kind: "usage" | "not-found" | "conflict";
  readonly message: string;
}
const ONE_LINE = /[\p{Cc}\p{Zl}\p{Zp}]/u;

// An artefact ID has the shape of a decision ID under the prefix a-.
function artefactShaped(id: string): boolean {
  return id.startsWith("a-") && isId(`d-${id.slice(2)}`);
}
function refusal(kind: TaskRefusal["kind"], message: string): TaskRefusal {
  return { kind, message };
}
function fieldRefusal(
  people: ReadonlySet<string>,
  fields: { readonly title?: string; readonly step?: string; readonly assignee?: string | null },
): TaskRefusal | null {
  const { title, step, assignee } = fields;
  if (title !== undefined && (title.trim() === "" || ONE_LINE.test(title)))
    return refusal("usage", "a task's title must be one line of text");
  if (step !== undefined && ONE_LINE.test(step))
    return refusal("usage", "a task's step must be one line of text");
  if (assignee !== undefined && assignee !== null && !people.has(assignee))
    return refusal("usage", `${assignee} is not a person of this project`);
  return null;
}
function createdRefusal(
  tasks: ReadonlyMap<string, Task>,
  people: ReadonlySet<string>,
  change: Extract<TaskChange, { change: "created" }>,
): TaskRefusal | null {
  if (tasks.has(change.id))
    return refusal("conflict", `a task already exists under ID ${change.id}`);
  const fields = fieldRefusal(people, change);
  if (fields) return fields;
  if (change.builtFrom !== null && !artefactShaped(change.builtFrom))
    return refusal("usage", "a task is built from an artefact ID: a- and six characters");
  if (change.parent === null) return null;
  if (change.kind === TaskKind.PLAN)
    return refusal("usage", "a plan has no parent; tasks nest one level deep");
  const parent = tasks.get(change.parent);
  if (!parent) return refusal("not-found", `no task named ${change.parent}`);
  if (parent.kind !== TaskKind.PLAN)
    return refusal(
      "usage",
      `${parent.id} is a task, not a plan; only a plan has children, one level deep`,
    );
  if (parent.state === TaskState.DONE)
    return refusal("conflict", `${parent.id} is done; reopen it first`);
  return null;
}
export function taskRefusal(
  tasks: ReadonlyMap<string, Task>,
  people: ReadonlySet<string>,
  change: TaskChange,
): TaskRefusal | null {
  if (change.change === "created") return createdRefusal(tasks, people, change);
  const task = tasks.get(change.id);
  if (!task) return refusal("not-found", `no task named ${change.id}`);
  const done = task.state === TaskState.DONE;
  switch (change.change) {
    case "assigned":
      return fieldRefusal(people, change);
    case "step":
      return done
        ? refusal("conflict", `${task.id} is done; reopen it first`)
        : fieldRefusal(people, change);
    case "done": {
      if (done) return refusal("conflict", `${task.id} is done already`);
      const open = [...tasks.values()].filter(
        (t) => t.parent === task.id && t.state === TaskState.OPEN,
      );
      return open.length
        ? refusal("conflict", `${task.id} has open children: ${open.map((t) => t.id).join(", ")}`)
        : null;
    }
    case "reopened": {
      if (!done) return refusal("conflict", `${task.id} is open`);
      if (change.reason.trim() === "")
        return refusal("usage", "sending a task back needs a reason");
      const parent = task.parent === null ? undefined : tasks.get(task.parent);
      return parent?.state === TaskState.DONE
        ? refusal("conflict", `its plan ${parent.id} is done; reopen the plan first`)
        : null;
    }
  }
}
export function changedTask(
  before: Task | undefined,
  change: TaskChange,
  at: string,
  by: string,
): Task {
  if (change.change === "created") {
    const { change: _change, ...fields } = change;
    return { ...fields, state: TaskState.OPEN, created: at, by };
  }
  if (!before) throw new Error(`no task named ${change.id}`);
  switch (change.change) {
    case "assigned":
      return { ...before, assignee: change.assignee };
    case "step":
      return { ...before, step: change.step };
    case "done":
      return { ...before, state: TaskState.DONE };
    case "reopened":
      return { ...before, state: TaskState.OPEN };
  }
}
