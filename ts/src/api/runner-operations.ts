import { type Actor, coreSettings, type Placement, type Run } from "#app";
import { endReasonLine } from "#core";
import { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import { settingsFor } from "./membership.ts";
import type { ApiOptions, Runners } from "./options.ts";
import { pageReply } from "./page-reply.ts";

const fields: Readonly<Record<string, readonly string[]>> = {
  "launch-read": ["project", "task"],
  "session-stop": ["project", "session"],
  "start-accept": ["project", "item", "seen"],
  "starts-set": ["project", "value"],
  sessions: ["project"],
  "machines-online": [],
  "page-reply": ["project", "thread", "text"],
};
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
function listed(run: Run, placement: Placement & { readonly live: boolean }, mine: boolean) {
  return {
    session: run.id,
    task: placement.task,
    agent: placement.kind,
    machine: placement.machine,
    thread: placement.thread,
    mine,
    starter: placement.starter,
    depth: placement.depth,
    live: placement.live,
    whyEnded: placement.live ? null : endReasonLine(run.endReason),
  };
}
// The project's starts setting, and the sessions lodge launched in it: the live ones first, then
// the latest ended ones.
// `mine` marks a session on a machine of the person asking.
async function sessions(options: ApiOptions, runners: Runners, project: string, who: string) {
  const hers = new Set(
    (await options.accounts.machines()).filter((m) => m.person === who).map((m) => m.id),
  );
  const placed = [];
  for (const run of await options.runs.runs(project)) {
    const placement = await runners.placements.ofSession(project, run.id);
    if (placement !== null) placed.push(listed(run, placement, hers.has(placement.machine)));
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
  const settings = await settingsFor(options, project, actor);
  if (settings === null) throw new ApiError("no-project", `no project named ${project}`);
  switch (operation) {
    case "launch-read":
      return answer(await runners.read(project, args.string("task")));
    case "session-stop":
      return answer(await runners.dispatch.stop(actor, project, args.string("session")));
    case "start-accept":
      return answer(
        await runners.dispatch.acceptStart(actor, project, args.string("item"), seen(args)),
      );
    case "page-reply":
      return answer(
        await pageReply(options, runners, args, project, coreSettings(settings), actor),
      );
    case "starts-set":
      await runners.starts.set(project, args.choice("value", ["at-once", "held"]), actor);
      return answer(null);
    default:
      return answer(await sessions(options, runners, project, actor.name));
  }
}
