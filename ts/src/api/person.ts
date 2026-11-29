import {
  type Actor,
  AddOutcome,
  coreSettings,
  presentHeld,
  reversibility,
  settleAfterMove,
  waitingAcross,
  withStarts,
  withSteps,
} from "#app";
import { actHandlers, actPersonOperation, isActPersonOperation } from "./acts.ts";
import { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import { isMachineOperation, machineOperation } from "./machines.ts";
import { settingsFor } from "./membership.ts";
import { isMoveOperation, moveOperation } from "./move-ops.ts";
import { exportTargetOperation, importOperation } from "./moving.ts";
import type { ApiOptions } from "./options.ts";
import { isRunnerOperation, runnerOperation } from "./runner-operations.ts";
import { isStartItemOperation, startItemOperation } from "./start-items.ts";
import { isTaskBranchOperation, taskBranchOperation } from "./task-branch.ts";
import { issueToken } from "./tokens.ts";

import {
  isWorkflowPersonOperation,
  settleWorkflowMap,
  workflowPersonOperation,
} from "./workflow-ops.ts";

const fields: Readonly<Record<string, readonly string[]>> = {
  import: ["project", "repository", "rev", "settingsRev"],
  "export-target": ["project", "target"],
  "token-issue": ["project", "label", "role"],
  "token-revoke": ["id"],
  tokens: [],
  projects: [],
  confirm: ["project", "ids", "words", "area"],
  held: ["project"],
  approve: ["project", "seq"],
  decline: ["project", "seq", "reason"],
  "waiting-across": [],
};
export function isPersonOperation(operation: string): boolean {
  return (
    Object.hasOwn(fields, operation) ||
    isMachineOperation(operation) ||
    isStartItemOperation(operation) ||
    isRunnerOperation(operation) ||
    isTaskBranchOperation(operation) ||
    isActPersonOperation(operation) ||
    isWorkflowPersonOperation(operation) ||
    isMoveOperation(operation)
  );
}
export interface PersonAnswer {
  readonly result: unknown;
  readonly checkFailed: boolean;
}
export async function personOperation(
  options: ApiOptions,
  operation: string,
  body: Record<string, unknown>,
  actor: Actor,
): Promise<PersonAnswer> {
  if (actor.kind !== "person")
    throw new ApiError("forbidden", `only the signed-in person may ${operation}`);
  if (isWorkflowPersonOperation(operation))
    return workflowPersonOperation(options, operation, body, actor);
  if (isMachineOperation(operation)) return machineOperation(options, operation, body, actor);
  if (isStartItemOperation(operation)) return startItemOperation(options, operation, body, actor);
  if (isRunnerOperation(operation)) return runnerOperation(options, operation, body, actor);
  if (isTaskBranchOperation(operation)) return taskBranchOperation(options, body, actor);
  if (isActPersonOperation(operation)) return actPersonOperation(options, operation, body, actor);
  if (isMoveOperation(operation)) return moveOperation(options, operation, body, actor);
  const args = new Args(operation, body);
  args.known(fields[operation] ?? []);
  if (operation === "import") return importOperation(options, actor.name, body);
  if (operation === "export-target") return exportTargetOperation(options, actor.name, body);
  switch (operation) {
    case "token-issue":
      await settingsFor(options, args.string("project"), actor);
      return {
        result: await issueToken(
          options,
          args.string("project"),
          args.string("label"),
          args.nullable("role"),
        ),
        checkFailed: false,
      };
    case "token-revoke":
      if (!(await options.accounts.revokeToken(args.string("id"))))
        throw new ApiError("not-found", "no live token with that id");
      return { result: null, checkFailed: false };
    case "tokens":
      return { result: await options.accounts.tokens(), checkFailed: false };
    case "projects":
      return { result: await options.projects.names(), checkFailed: false };
    case "waiting-across":
      return {
        result: await waitingAcross(
          options.projects,
          async (project) =>
            withSteps(
              withStarts(
                options
                  .lodgeFor(
                    project,
                    coreSettings((await options.projects.settings(project)) ?? {}),
                    actor,
                  )
                  .acting(actHandlers(options)),
                options.startItems,
                options.tasks,
                options,
              ),
              options,
            ),
          actor.name,
        ),
        checkFailed: false,
      };
  }
  const project = args.string("project"),
    settings = await settingsFor(options, project, actor);
  if (settings === null) throw new ApiError("no-project", `no project named ${project}`);
  const lodge = options.lodgeFor(project, coreSettings(settings), actor);
  if (operation === "confirm") {
    const ids = args.body["ids"];
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string"))
      return args.fail("ids", "a list of strings");
    const result = await lodge.confirm(ids, args.string("words"), { area: args.nullable("area") });
    return { result, checkFailed: result.outcome === AddOutcome.CHECK_FAILED };
  }
  const handlers = actHandlers(options);
  if (operation === "held") {
    const own = (await lodge.held())
      .filter((h) => h.person === actor.name)
      .sort((a, b) => a.seq - b.seq);
    return {
      result: await Promise.all(
        own.map(async (h) => presentHeld(h, await reversibility(handlers, h))),
      ),
      checkFailed: false,
    };
  }
  const seq = args.body["seq"];
  if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 1)
    return args.fail("seq", "a positive whole number");
  if (operation === "approve") {
    const held = (await lodge.held()).find((h) => h.seq === seq);
    const before =
      held?.kind === "act" && held.state === "open" && held.act === "workflow-change"
        ? ((await options.workflow?.positions.all(project)) ?? [])
        : [];
    const result = await lodge.approve(seq, handlers);
    const mapped = await settleWorkflowMap(options, project, before);
    if (result.kind === "act")
      return {
        result:
          held?.kind === "act" && held.task !== null
            ? { ...result, settled: await settleAfterMove(options, project, held.task) }
            : mapped
              ? { ...result, settled: mapped }
              : result,
        checkFailed: false,
      };
    const outcome = result.kind === "add" ? result.added : result.written;
    return { result, checkFailed: outcome.outcome === AddOutcome.CHECK_FAILED };
  }
  const held = (await lodge.held()).find((h) => h.seq === seq);
  await lodge.decline(seq, args.string("reason"), handlers);
  const settled =
    held?.kind === "act" && held.state === "flagged" && held.act === "reopen" && held.task !== null
      ? await settleAfterMove(options, project, held.task)
      : "stay";
  return {
    result: settled === "conflict" || settled === "failed" ? { settled } : null,
    checkFailed: false,
  };
}
