import {
  type ActHandler,
  type ActHandlers,
  type Actor,
  actScope,
  coreSettings,
  type Lodge,
  messageHandler,
  moveHandler,
  rulesChange,
  setRules,
  settingsChange,
  settleAfterMove,
  type WorkflowStores,
  workflowChange,
} from "#app";
import { ActKind } from "#core";
import { Args } from "./args.ts";
import { projectTokenOf } from "./auth.ts";
import { ApiError } from "./errors.ts";
import { settingsFor } from "./membership.ts";
import type { ApiOptions } from "./options.ts";

// Confirm releases the unattended consequences of a move after the act is marked approved.
function confirmingMove(options: ApiOptions, kind: "go" | "send-back" | "reopen"): ActHandler {
  return {
    ...moveHandler(options, kind),
    confirmed: async (project, effect) => {
      const task = (effect.after as { task: string }).task;
      await options.runners?.enterStep(project, task);
    },
  };
}
// The handler of each kind of act, over the project's workflow stores; a kind absent has none yet.
export const ACT_HANDLERS: Partial<
  Readonly<Record<ActKind, (stores: WorkflowStores, options: ApiOptions) => ActHandler>>
> = {
  "workflow-change": (stores) => workflowChange(stores.workflows),
  "start-rules-change": (stores) => workflowChange(stores.workflows, true),
  "repository-change": (stores) => settingsChange(stores.settings, true),
  "settings-change": (stores) => settingsChange(stores.settings),
  "rules-change": (stores) => rulesChange(stores.settings),
  go: (_stores, options) => confirmingMove(options, "go"),
  "send-back": (_stores, options) => confirmingMove(options, "send-back"),
  reopen: (_stores, options) => confirmingMove(options, "reopen"),
  message: (_stores, options) =>
    messageHandler(async (project, actor) =>
      options.lodgeFor(
        project,
        coreSettings((await options.projects.settings(project)) ?? {}),
        actor,
      ),
    ),
};
// The registered handlers over options' workflow stores, with options' own; each must act on the
// scope its kind does.
export function actHandlers(options: ApiOptions): ActHandlers {
  const stores = options.workflow;
  if (stores === undefined)
    return {
      message: messageHandler(async (project, actor) =>
        options.lodgeFor(
          project,
          coreSettings((await options.projects.settings(project)) ?? {}),
          actor,
        ),
      ),
      ...options.acts,
    };
  const handlers: ActHandlers = {
    ...Object.fromEntries(
      Object.entries(ACT_HANDLERS).map(([kind, make]) => [kind, make(stores, options)]),
    ),
    ...options.acts,
  };
  for (const [kind, handler] of Object.entries(handlers)) {
    const scope = actScope(kind as ActKind);
    if (scope !== null && handler.scope !== scope)
      throw new Error(`${kind} acts on the ${scope}, but its handler on the ${handler.scope}`);
  }
  return handlers;
}
export const ACT_FIELDS: Readonly<Record<string, readonly string[]>> = {
  relay: ["act", "person", "task", "words", "where", "when", "payload"],
  "held-counts": [],
};
export function isActOperation(operation: string): boolean {
  return Object.hasOwn(ACT_FIELDS, operation);
}
export async function actOperation(
  options: ApiOptions,
  args: Args,
  project: string,
  actor: Actor,
  lodge: Lodge,
): Promise<unknown> {
  if (args.operation === "held-counts") return lodge.heldCounts();
  const ports = {
    handlers: actHandlers(options),
    settings: options.workflow?.settings ?? { acts: async () => ({}) },
    members: await options.projects.members(project),
    token: projectTokenOf(actor),
  };
  const answer = await lodge.relay(ports, {
    project,
    act: args.choice("act", Object.values(ActKind)),
    person: args.string("person"),
    task: args.nullable("task"),
    words: args.string("words"),
    where: args.string("where"),
    when: args.nullable("when"),
    payload: args.body["payload"] ?? null,
  });
  return answer.state === "flagged" && args.nullable("task") !== null
    ? { ...answer, settled: await settleAfterMove(options, project, args.string("task")) }
    : answer;
}
export function isActPersonOperation(operation: string): boolean {
  return operation === "rules-set";
}
// Her own change of the act rules; the caller has checked that the actor is the signed-in person.
export async function actPersonOperation(
  options: ApiOptions,
  operation: string,
  body: Record<string, unknown>,
  actor: Actor,
): Promise<{ readonly result: unknown; readonly checkFailed: boolean }> {
  const args = new Args(operation, body);
  args.known(["project", "rules"]);
  const project = args.string("project");
  if ((await settingsFor(options, project, actor)) === null)
    throw new ApiError("no-project", `no project named ${project}`);
  if (options.workflow === undefined)
    throw new ApiError("usage", "this server keeps no act rules; nothing was written");
  return {
    result: await setRules(options.workflow.settings, project, actor, args.object("rules")),
    checkFailed: false,
  };
}
