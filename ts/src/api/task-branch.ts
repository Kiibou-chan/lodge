import { type Actor, ProjectTasks } from "#app";
import type { Task } from "#core";
import { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import { settingsFor } from "./membership.ts";
import type { ApiOptions } from "./options.ts";

export function isTaskBranchOperation(operation: string): operation is "task-branch" {
  return operation === "task-branch";
}
// The caller has checked that the actor is the signed-in person.
export async function taskBranchOperation(
  options: ApiOptions,
  body: Record<string, unknown>,
  actor: Actor,
): Promise<{ readonly result: Task; readonly checkFailed: boolean }> {
  const args = new Args("task-branch", body);
  args.known(["project", "id", "branch"]);
  const project = args.string("project");
  if ((await settingsFor(options, project, actor)) === null)
    throw new ApiError("no-project", `no project named ${project}`);
  const tasks = new ProjectTasks(
    options.tasks,
    { entropy: () => options.random(8) },
    project,
    actor,
  );
  return {
    result: await tasks.branch(args.string("id"), args.string("branch")),
    checkFailed: false,
  };
}
