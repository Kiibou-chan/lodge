import type { Actor, LaunchAnswer } from "#app";
import type { AgentKind } from "#core";
import type { Args } from "./args.ts";
import { projectTokenOf } from "./auth.ts";
import { ApiError } from "./errors.ts";
import type { ApiOptions } from "./options.ts";
import { runnersOf } from "./runner-operations.ts";

export const LAUNCH_FIELDS: Readonly<Record<string, readonly string[]>> = {
  "session-launch": ["task", "agent", "subject", "seen", "step"],
};
// The person launches with the last event of the task she read; a live session lodge started
// launches without one; startRules decides either way.
export async function launchOperation(
  options: ApiOptions,
  args: Args,
  project: string,
  actor: Actor,
): Promise<LaunchAnswer> {
  const runners = runnersOf(options);
  let seen: number | null = null;
  if (actor.kind === "agent") {
    const live =
      projectTokenOf(actor) === null &&
      actor.session !== null &&
      (await runners.placements.ofSession(project, actor.session.id))?.live === true;
    if (!live) throw new ApiError("forbidden", "only a live session or the person starts sessions");
    args.known(["project", "task", "agent", "subject", "step"]);
  } else {
    const given = args.body["seen"];
    seen = typeof given === "number" ? given : null;
  }
  return runners.dispatch.launch(actor, {
    project,
    task: args.string("task"),
    agent: args.string("agent") as AgentKind,
    subject: args.nullable("subject"),
    seen,
    step: args.nullable("step"),
  });
}
