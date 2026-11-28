import type { Actor, Placement, Run } from "#app";
import { oneLine } from "#core";
import { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import { settingsFor } from "./membership.ts";
import type { ApiOptions, Runners } from "./options.ts";

const fields: Readonly<Record<string, readonly string[]>> = {
  "launch-read": ["project", "task"],
  "session-stop": ["project", "session"],
  "start-accept": ["project", "item", "seen"],
  "starts-set": ["project", "value"],
  sessions: ["project"],
  "machines-online": [],
};
// The most characters of an agent's own words on why its session ended, and of a runner's code.
const REASON = 500;
const CODE = 64;
const ENDED_LISTED = 20;
export function isRunnerOperation(operation: string): boolean {
  return Object.hasOwn(fields, operation);
}
export function runnersOf(options: ApiOptions): Runners {
  if (!options.runners)
    throw new ApiError(
      "not-found",
      "this server was started without runners; it launches no sessions",
    );
  return options.runners;
}
type EndReason =
  | { readonly by: "agent"; readonly text: string }
  | { readonly by: "runner"; readonly code: string };
const bounded = (text: string, limit: number) => Array.from(oneLine(text)).slice(0, limit).join("");
// Why the run ended, on one line and bounded: the agent's own words, or its runner's code; null
// when neither was given. The field is optional until runs carry it.
function endReason(run: Run): EndReason | null {
  const given: unknown = (run as Run & { readonly endReason?: unknown }).endReason;
  if (typeof given !== "object" || given === null) return null;
  const { by, text, code } = given as Record<string, unknown>;
  if (by === "agent" && typeof text === "string" && text !== "")
    return { by, text: bounded(text, REASON) };
  if (by === "runner" && typeof code === "string" && code !== "")
    return { by, code: bounded(code, CODE) };
  return null;
}
function listed(run: Run, placement: Placement & { readonly live: boolean }) {
  return {
    session: run.id,
    task: placement.task,
    agent: placement.kind,
    machine: placement.machine,
    starter: placement.starter,
    depth: placement.depth,
    live: placement.live,
    endReason: placement.live ? null : endReason(run),
  };
}
// The project's starts setting, and the sessions lodge launched in it: the live ones first, then
// the latest ended ones.
async function sessions(options: ApiOptions, runners: Runners, project: string) {
  const placed = [];
  for (const run of await options.runs.runs(project)) {
    const placement = await runners.placements.ofSession(project, run.id);
    if (placement !== null) placed.push(listed(run, placement));
  }
  placed.reverse();
  return {
    starts: await runners.starts.get(project),
    sessions: [
      ...placed.filter((s) => s.live),
      ...placed.filter((s) => !s.live).slice(0, ENDED_LISTED),
    ],
  };
}
function seen(args: Args): number {
  const value = args.body["seen"];
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    args.fail("seen", "the last event of the task you read, as a whole number");
  return value;
}
export async function runnerOperation(
  options: ApiOptions,
  operation: string,
  body: Record<string, unknown>,
  actor: Extract<Actor, { readonly kind: "person" }>,
): Promise<{ readonly result: unknown; readonly checkFailed: false }> {
  const args = new Args(operation, body);
  args.known(fields[operation] ?? []);
  const runners = runnersOf(options);
  const answer = (result: unknown) => ({ result, checkFailed: false as const });
  if (operation === "machines-online") return answer(runners.hub.online(actor.name));
  const project = args.string("project");
  if ((await settingsFor(options, project, actor)) === null)
    throw new ApiError("no-project", `no project named ${project}`);
  switch (operation) {
    case "launch-read":
      return answer(await runners.read(project, args.string("task")));
    case "session-stop":
      return answer(await runners.dispatch.stop(actor, project, args.string("session")));
    case "start-accept":
      return answer(
        await runners.dispatch.acceptStart(actor, project, args.string("item"), seen(args)),
      );
    case "starts-set":
      await runners.starts.set(project, args.choice("value", ["at-once", "held"]), actor);
      return answer(null);
    default:
      return answer(await sessions(options, runners, project));
  }
}
