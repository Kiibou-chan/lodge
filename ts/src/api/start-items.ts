import { type Actor, answerStart } from "#app";
import { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import { settingsFor } from "./membership.ts";
import type { ApiOptions } from "./options.ts";

const HOW = { "start-dismiss": "dismissed", "start-confirm": "confirmed" } as const;
export function isStartItemOperation(operation: string): operation is keyof typeof HOW {
  return Object.hasOwn(HOW, operation);
}
// The caller has checked that the actor is the signed-in person.
export async function startItemOperation(
  options: ApiOptions,
  operation: keyof typeof HOW,
  body: Record<string, unknown>,
  actor: Actor,
): Promise<{ readonly result: null; readonly checkFailed: boolean }> {
  const args = new Args(operation, body);
  args.known(["project", "item"]);
  const project = args.string("project"),
    item = args.string("item");
  if ((await settingsFor(options, project, actor)) === null)
    throw new ApiError("no-project", `no project named ${project}`);
  await answerStart(options.startItems, options.tasks, project, actor, item, HOW[operation]);
  return { result: null, checkFailed: false };
}
