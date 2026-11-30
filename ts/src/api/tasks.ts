import { type Actor, type Lodge, ProjectTasks, reopenTask, taskBrief } from "#app";
import { TaskKind } from "#core";
import type { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import type { ApiOptions } from "./options.ts";

export const TASK_FIELDS: Readonly<Record<string, readonly string[]>> = {
  "task-new": ["title", "text", "kind", "parent", "assignee", "step", "builtFrom"],
  "task-show": ["id"],
  "task-list": [],
  "task-assign": ["id", "assignee"],
  "task-step": ["id", "step"],
  "task-built-from": ["id", "builtFrom"],
  "task-done": ["id"],
  "task-reopen": ["id", "reason", "where", "when"],
  brief: ["task"],
};
export function isTaskOperation(operation: string): boolean {
  return Object.hasOwn(TASK_FIELDS, operation);
}
export async function taskOperation(
  options: ApiOptions,
  args: Args,
  project: string,
  actor: Actor,
  lodge: Lodge,
): Promise<unknown> {
  const tasks = new ProjectTasks(
    options.tasks,
    { entropy: () => options.random(8) },
    project,
    actor,
    options.workflow?.workflows ?? null,
  );
  switch (args.operation) {
    case "brief":
      return taskBrief(
        {
          clock: options.clock,
          workflow: options.workflow,
          tasks: options.tasks,
          runs: options.runs,
          artefacts: options.artefacts,
          store: options.projects.storeFor(project, actor),
        },
        project,
        actor,
        args.string("task"),
      );
    case "task-new":
      return tasks.create({
        title: args.string("title"),
        text: args.string("text", ""),
        kind: args.choice("kind", [TaskKind.PLAN, TaskKind.TASK], TaskKind.TASK),
        parent: args.nullable("parent"),
        assignee: args.nullable("assignee"),
        step: args.string("step", ""),
        builtFrom: args.nullable("builtFrom"),
      });
    case "task-show":
      return tasks.show(args.string("id"));
    case "task-list":
      return tasks.list();
    case "task-assign":
      return tasks.assign(args.string("id"), args.nullable("assignee"));
    case "task-step":
      return tasks.step(args.string("id"), args.string("step"));
    case "task-built-from":
      return tasks.builtFrom(args.string("id"), args.nullable("builtFrom"));
    case "task-done":
      return tasks.done(args.string("id"));
    case "task-reopen":
      return reopenTask(tasks, lodge, actor, {
        id: args.string("id"),
        reason: args.string("reason"),
        where: args.string("where", ""),
        when: args.nullable("when"),
      });
    default:
      throw new ApiError("not-found", `no operation named ${args.operation}`);
  }
}
