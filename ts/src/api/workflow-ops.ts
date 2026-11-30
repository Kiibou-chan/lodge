import { type Actor, NotFound, settleAfterMove, setWorkflow, setWorkflowSettings } from "#app";
import { type StepPosition, startRuleProblems } from "#core";
import { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import { settingsFor } from "./membership.ts";
import type { ApiOptions } from "./options.ts";

export const WORKFLOW_FIELDS: Readonly<Record<string, readonly string[]>> = {
  "workflow-show": ["kind"],
  "workflow-history": ["kind"],
  "workflow-settings": [],
  "may-start": ["task", "role", "as", "depth"],
};
export function isWorkflowOperation(operation: string): boolean {
  return Object.hasOwn(WORKFLOW_FIELDS, operation);
}
function stores(options: ApiOptions) {
  if (!options.workflow)
    throw new ApiError("usage", "this server keeps no workflows; nothing was written");
  return options.workflow;
}
export async function workflowOperation(
  options: ApiOptions,
  args: Args,
  project: string,
  actor: Actor,
): Promise<unknown> {
  const w = stores(options);
  if (args.operation === "workflow-settings") return w.settings.of(project);
  if (args.operation !== "may-start") {
    const kind = args.choice("kind", ["plan", "task"], "plan");
    return args.operation === "workflow-show"
      ? w.workflows.current(project, kind)
      : w.workflows.history(project, kind);
  }
  const task = (await options.tasks.tasks(project)).find((t) => t.id === args.string("task"));
  if (!task) throw new NotFound(`no task named ${args.string("task")}`);
  const flow = await w.workflows.current(project, task.kind);
  if (!flow) throw new ApiError("usage", "adopt a workflow first: lodge workflow adopt");
  const session = actor.kind === "agent" ? actor.session : null;
  const placement =
    session && options.runners
      ? await options.runners.placements.ofSession(project, session.id)
      : null;
  const live =
    placement && options.runners
      ? (await options.runners.placements.counts(project, placement.session)).live
      : 0;
  const depth = args.body["depth"] ?? (placement ? placement.depth + 1 : 0);
  if (typeof depth !== "number" || !Number.isSafeInteger(depth) || depth < 0)
    return args.fail("depth", "a nonnegative whole number");
  const as = args.nullable("as");
  const problems = startRuleProblems(
    flow.workflow.start,
    {
      person: actor.kind === "person" && as === null,
      role: as ?? (actor.kind === "agent" ? actor.role : null),
    },
    args.string("role"),
    depth,
    live,
  );
  return { allowed: problems.length === 0, problems };
}
export function isWorkflowPersonOperation(operation: string): boolean {
  return ["workflow-set", "workflow-adopt", "settings-set"].includes(operation);
}
export async function workflowPersonOperation(
  options: ApiOptions,
  operation: string,
  body: Record<string, unknown>,
  actor: Actor,
) {
  const args = new Args(operation, body);
  args.known(operation === "settings-set" ? ["project", "settings"] : ["project", "text", "map"]);
  const project = args.string("project");
  if ((await settingsFor(options, project, actor)) === null)
    throw new ApiError("no-project", `no project named ${project}`);
  const w = stores(options);
  const before = operation === "workflow-set" ? await w.positions.all(project) : [];
  const result =
    operation === "settings-set"
      ? await setWorkflowSettings(w.settings, project, actor, args.object("settings"))
      : await setWorkflow(w.workflows, project, actor, {
          ...(body["text"] === undefined ? {} : { text: args.string("text") }),
          map: args.object("map", {}),
          adopt: operation === "workflow-adopt",
        });
  const settled = await settleWorkflowMap(options, project, before);
  return { result: settled ? { ...(result as object), settled } : result, checkFailed: false };
}

// A mapped child's write stands when its parent's separate settle cannot finish.
export async function settleWorkflowMap(
  options: ApiOptions,
  project: string,
  before: readonly StepPosition[],
): Promise<"conflict" | "failed" | null> {
  let problem: "conflict" | "failed" | null = null;
  for (const position of before) {
    if (position.step === "done") continue;
    if ((await options.workflow?.positions.of(project, position.task))?.step !== "done") continue;
    const settled = await settleAfterMove(options, project, position.task);
    if (settled === "conflict" || settled === "failed") problem ??= settled;
  }
  return problem;
}
