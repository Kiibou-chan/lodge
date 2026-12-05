import type { Acts, MovesOn, Step, Task, TaskFlag } from "../../api/tasks.ts";

// A flag on a task, in words.
export const flagWords = (flag: TaskFlag): string =>
  flag.kind === "silent" ? "A session is silent" : `Fix round ${flag.round} at ${flag.step}`;

// Who acts at a step, in words; a role held by a person names the task's assignee.
export function actorOf(acts: Acts, task: Task): string {
  switch (acts.kind) {
    case "person":
      return acts.name;
    case "person-role":
      return task.assignee ? `${task.assignee} (${acts.role})` : `the ${acts.role}, not assigned`;
    case "lodge":
      return "lodge";
    case "agent":
      return `a ${acts.role} session`;
  }
}

const after = (step: Step) =>
  step.onPass === "done" ? "the task is done" : `on to ${step.onPass}`;

// What moves a task on from a step, in words.
export function movesOnOf(step: Step): string {
  const on: MovesOn = step.movesOn;
  switch (on.kind) {
    case "go":
      return `Your approval, then ${after(step)}.`;
    case "next":
      return `The start of the next step, then ${after(step)}.`;
    case "children-done":
      return `Every child task done, then ${after(step)}.`;
    case "findings": {
      const reviews = step.reviews === 1 ? "A review" : `${step.reviews} reviews`;
      const fail = step.onFail ? `; otherwise back to ${step.onFail}` : "";
      return `${reviews} with no finding above ${on.above}, then ${after(step)}${fail}.`;
    }
  }
}
