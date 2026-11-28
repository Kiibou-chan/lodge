import { branchNameProblem } from "./branch-name.ts";
import { isWorkItemId } from "./work-items.ts";

export const TaskKind = { PLAN: "plan", TASK: "task" } as const;
export type TaskKind = (typeof TaskKind)[keyof typeof TaskKind];
export const TaskState = { OPEN: "open", DONE: "done" } as const;
export type TaskState = (typeof TaskState)[keyof typeof TaskState];
interface TaskMark {
  readonly by: string;
  readonly at: string;
}
// where and when are the place and time of the person's words, as for a person's thread message.
interface TaskReopened extends TaskMark {
  readonly reason: string;
  readonly where: string;
  readonly when: string | null;
}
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
  readonly stepSet: TaskMark | null;
  readonly markedDone: TaskMark | null;
  readonly reopened: TaskReopened | null;
  readonly branch: string | null;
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
  | { readonly change: "built-from"; readonly id: string; readonly builtFrom: string | null }
  | { readonly change: "branch"; readonly id: string; readonly branch: string }
  | {
      readonly change: "reopened";
      readonly id: string;
      readonly reason: string;
      readonly where: string;
      readonly when: string | null;
    };
export interface TaskRefusal {
  readonly kind: "usage" | "not-found" | "conflict" | "forbidden";
  readonly message: string;
}
const ONE_LINE = /[\p{Cc}\p{Zl}\p{Zp}]/u;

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
function builtFromRefusal(builtFrom: string | null): TaskRefusal | null {
  return builtFrom !== null && !isWorkItemId("a", builtFrom)
    ? refusal("usage", "a task is built from an artefact ID: a- and six characters")
    : null;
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
  const builtFrom = builtFromRefusal(change.builtFrom);
  if (builtFrom || change.parent === null) return builtFrom;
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
// Who makes a change: a person, lodge itself, an agent's act in a person's name, or an agent.
export type TaskChanger = "person" | "lodge" | "relayed" | "agent";
export function taskRefusal(
  tasks: ReadonlyMap<string, Task>,
  people: ReadonlySet<string>,
  change: TaskChange,
  changer: TaskChanger,
): TaskRefusal | null {
  if (change.change === "created") return createdRefusal(tasks, people, change);
  if (change.change === "reopened" && changer !== "person" && changer !== "relayed")
    return refusal(
      "forbidden",
      "only a person sends a task back; an agent token cannot reopen a task",
    );
  if (change.change === "branch" && changer !== "person" && changer !== "lodge")
    return refusal("forbidden", "only a person or lodge names a task's branch");
  const task = tasks.get(change.id);
  if (!task) return refusal("not-found", `no task named ${change.id}`);
  const done = task.state === TaskState.DONE;
  switch (change.change) {
    case "assigned":
      return fieldRefusal(people, change);
    case "built-from":
      return builtFromRefusal(change.builtFrom);
    case "branch": {
      if (task.parent !== null)
        return refusal("usage", `${task.id} uses its plan's branch; name ${task.parent}'s`);
      const problem = branchNameProblem(change.branch);
      return problem === null ? null : refusal("usage", `a task's ${problem}`);
    }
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
      if (change.where.trim() === "")
        return refusal("usage", "sending a task back needs where, the place of the words");
      if (ONE_LINE.test(change.where))
        return refusal("usage", "sending a task back needs where on one line");
      if (change.when !== null && ONE_LINE.test(change.when))
        return refusal("usage", "sending a task back needs when on one line");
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
    return {
      ...fields,
      state: TaskState.OPEN,
      created: at,
      by,
      stepSet: null,
      markedDone: null,
      reopened: null,
      branch: null,
    };
  }
  if (!before) throw new Error(`no task named ${change.id}`);
  switch (change.change) {
    case "assigned":
      return { ...before, assignee: change.assignee };
    case "built-from":
      return { ...before, builtFrom: change.builtFrom };
    case "branch":
      return { ...before, branch: change.branch };
    case "step":
      return { ...before, step: change.step, stepSet: { by, at } };
    case "done":
      return { ...before, state: TaskState.DONE, markedDone: { by, at } };
    case "reopened": {
      const { reason, where, when } = change;
      return { ...before, state: TaskState.OPEN, reopened: { by, at, reason, where, when } };
    }
  }
}
