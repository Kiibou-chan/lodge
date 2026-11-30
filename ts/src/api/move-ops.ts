import { type Actor, back, go } from "#app";
import { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import { settingsFor } from "./membership.ts";
import type { ApiOptions } from "./options.ts";

export function isMoveOperation(operation: string): boolean {
  return operation === "go" || operation === "back";
}
// Person operations are authenticated before reaching this dispatch.
export async function moveOperation(
  options: ApiOptions,
  operation: string,
  body: Record<string, unknown>,
  actor: Actor,
) {
  const args = new Args(operation, body);
  args.known(["project", "task", ...(operation === "back" ? ["target", "reason"] : [])]);
  const project = args.string("project");
  if ((await settingsFor(options, project, actor)) === null)
    throw new ApiError("no-project", `no project named ${project}`);
  return {
    result:
      operation === "go"
        ? await go(options, project, actor, args.string("task"))
        : await back(
            options,
            project,
            actor,
            args.string("task"),
            args.nullable("target"),
            args.string("reason"),
          ),
    checkFailed: false,
  };
}
