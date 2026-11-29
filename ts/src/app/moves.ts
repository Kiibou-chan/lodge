import {
  cleanText,
  END_STEP,
  goMove,
  type Settled,
  type StepMove,
  sendBack,
  settle,
  type TaskChange,
} from "#core";
import type { ActEffect, ActStamp } from "./act-model.ts";
import { Conflict, LodgeError } from "./errors.ts";
import { type MoveDeps, moveActor, moveFacts } from "./move-actors.ts";
import { type Actor, LODGE, type Writer } from "./ports.ts";
import type { ActHandler } from "./workflow-ports.ts";

type Context = { readonly person: string; readonly task?: string | null };
type Moving = Extract<Settled, { kind: "move" }>;
interface Payload {
  readonly task: string;
  readonly target: string | null;
  readonly reason: string | null;
}
function payloadOf(value: unknown, kind: string): Payload {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new LodgeError("payload must name a task");
  const p = value as Record<string, unknown>;
  if (Object.keys(p).some((k) => !["task", "target", "reason"].includes(k)))
    throw new LodgeError("payload reads only task, target, and reason");
  if (typeof p["task"] !== "string" || !p["task"]) throw new LodgeError("payload must name a task");
  const target = p["target"] ?? null;
  const reason = typeof p["reason"] === "string" ? cleanText(p["reason"]) : (p["reason"] ?? null);
  if (target !== null && typeof target !== "string")
    throw new LodgeError("target must name a step");
  if (kind !== "go" && (typeof reason !== "string" || reason === ""))
    throw new LodgeError("send back needs a reason");
  if (reason !== null && typeof reason !== "string") throw new LodgeError("reason must be text");
  return { task: p["task"], target, reason };
}
async function proposed(
  deps: MoveDeps,
  project: string,
  actor: Actor,
  kind: string,
  p: Payload,
  context?: Context,
) {
  if (context?.task !== undefined && context.task !== p.task)
    throw new LodgeError("payload task must match the relay task");
  const read = await moveFacts(deps, project, p.task);
  const from = await moveActor(deps, project, actor, read.task, read.facts.step.acts, context);
  if (kind === "go") {
    const result = goMove(read.workflow, read.facts, from);
    if (result.kind === "stay") throw new LodgeError(result.why.join("; "));
    return { ...read, result };
  }
  if ((kind === "reopen") !== (read.facts.position.step === END_STEP))
    throw new LodgeError("use reopen from done, and send-back from an open step");
  const to = sendBack(read.workflow, read.facts.position.step, p.target);
  if (typeof to !== "string") throw new LodgeError(to.message);
  return {
    ...read,
    result: { kind: "move", to, basis: "go", skipped: [], rests: [], claims: [] } as Moving,
  };
}
async function write(
  deps: MoveDeps,
  project: string,
  writer: Writer,
  task: string,
  from: string,
  result: Moving,
  reason: string | null,
  stamp: ActStamp | null,
) {
  const move: StepMove = {
    task,
    from,
    to: result.to,
    entry: 0,
    by: "",
    at: "",
    basis: result.basis,
    skipped: result.skipped,
    rests: result.rests,
    claims: result.claims,
    reason,
    relayed: null,
    reverses: null,
  };
  const change: TaskChange | null =
    result.to === END_STEP
      ? { change: "done", id: task }
      : from === END_STEP
        ? { change: "reopened", id: task, reason: reason ?? "", where: "workflow", when: null }
        : null;
  return deps.workflow?.positions.move(project, writer, move, change, stamp);
}
export async function go(deps: MoveDeps, project: string, actor: Actor, task: string) {
  const read = await proposed(deps, project, actor, "go", { task, target: null, reason: null });
  const position = await write(
    deps,
    project,
    actor,
    task,
    read.facts.position.step,
    read.result,
    null,
    null,
  );
  return {
    position,
    settled: read.result.to === END_STEP ? await settleAfterMove(deps, project, task) : "stay",
  };
}
export async function back(
  deps: MoveDeps,
  project: string,
  actor: Actor,
  task: string,
  target: string | null,
  reason: string,
) {
  const current = await deps.workflow?.positions.of(project, task);
  const kind = current?.step === END_STEP ? "reopen" : "send-back";
  const p = payloadOf({ task, target, reason }, kind);
  const read = await proposed(deps, project, actor, kind, p);
  return {
    position: await write(
      deps,
      project,
      actor,
      task,
      read.facts.position.step,
      read.result,
      p.reason,
      null,
    ),
  };
}
// Settling is a separate transaction after the write that caused it, retried once on Conflict.
export async function settleTask(
  deps: MoveDeps,
  project: string,
  task: string,
): Promise<"stay" | "moved" | "conflict" | "failed"> {
  if (!deps.workflow || !(await deps.workflow.positions.of(project, task))) return "stay";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const read = await moveFacts(deps, project, task);
      const result = settle(read.workflow, read.facts);
      if (result.kind === "stay") return "stay";
      await write(deps, project, LODGE, task, read.facts.position.step, result, null, null);
      if (result.to === END_STEP) {
        const parent = await settleAfterMove(deps, project, task);
        if (parent === "conflict" || parent === "failed") return parent;
      }
      return "moved";
    } catch (error) {
      if (!(error instanceof Conflict)) throw error;
      if (attempt === 1) return "conflict";
    }
  }
  return "conflict";
}
async function settleParent(deps: MoveDeps, project: string, task: string) {
  const parent = (await deps.tasks.tasks(project)).find((t) => t.id === task)?.parent;
  return parent ? settleTask(deps, project, parent) : "stay";
}
// The child's move stands even when its parent's separate settle cannot finish.
export async function settleAfterMove(deps: MoveDeps, project: string, task: string) {
  if ((await deps.workflow?.positions.of(project, task))?.step !== END_STEP) return "stay";
  try {
    return await settleParent(deps, project, task);
  } catch (error) {
    if (error instanceof LodgeError) return "failed";
    throw error;
  }
}
interface MoveEffect {
  readonly task: string;
  readonly step: string;
  readonly act: number;
  readonly runs: readonly string[];
}
const CLOSED = "send it back instead";
export function moveHandler(deps: MoveDeps, kind: "go" | "send-back" | "reopen"): ActHandler {
  const effectMove = async (project: string, effect: ActEffect) => {
    const after = effect.after as MoveEffect;
    const moves = (await deps.workflow?.positions.moves(project, after.task)) ?? [];
    return { after, moves, move: moves.find((m) => m.relayed === after.act) };
  };
  const reversible = async (project: string, effect: ActEffect) => {
    const { after, moves, move } = await effectMove(project, effect);
    if (!move || moves.at(-1)?.seq !== move.seq) return CLOSED;
    const workflow = await deps.workflow?.workflows.current(
      project,
      (effect.before as { kind: "task" | "plan" }).kind,
    );
    if (!workflow || workflow.version > move.seq) return CLOSED;
    if (
      (await deps.runs.runs(project)).some(
        (r) => r.task === after.task && !after.runs.includes(r.id),
      )
    )
      return CLOSED;
    if (
      (await deps.artefacts.artefacts(project, after.task)).some((a) =>
        a.versions.some((v) => v.seq > move.seq),
      )
    )
      return CLOSED;
    for (const position of (await deps.workflow?.positions.all(project)) ?? []) {
      if (
        (await deps.workflow?.positions.moves(project, position.task))?.some((m) =>
          m.rests.includes(move.seq),
        )
      )
        return CLOSED;
    }
    return null;
  };
  return {
    scope: "task",
    async check(project, actor, payload, context) {
      try {
        await proposed(deps, project, actor, kind, payloadOf(payload, kind), context);
        return [];
      } catch (error) {
        if (error instanceof LodgeError) return [error.message];
        throw error;
      }
    },
    async apply(project, actor, payload, stamp, context) {
      const state = (await deps.projects.storeFor(project, actor).actHistory()).find(
        (h) => h.seq === stamp.seq,
      )?.state;
      if (state !== undefined && state !== stamp.from) return "already";
      const p = payloadOf(payload, kind);
      const read = await proposed(deps, project, actor, kind, p, context);
      const effect: ActEffect = {
        before: read.facts.position,
        after: {
          task: p.task,
          step: read.result.to,
          act: stamp.seq,
          runs: (await deps.runs.runs(project)).filter((r) => r.task === p.task).map((r) => r.id),
        } satisfies MoveEffect,
      };
      const written = await write(
        deps,
        project,
        actor,
        p.task,
        read.facts.position.step,
        read.result,
        p.reason,
        { ...stamp, effect },
      );
      if (written === "already") return "already";
      return effect;
    },
    reversible,
    async reverse(project, actor, effect, reason, stamp) {
      const state = (await deps.projects.storeFor(project, actor).actHistory()).find(
        (h) => h.seq === stamp.seq,
      )?.state;
      if (state !== undefined && state !== stamp.from) return "already";
      const why = await reversible(project, effect);
      if (why) throw new Conflict(`no longer reversible: ${why}`);
      const { move } = await effectMove(project, effect);
      if (!move) throw new Conflict(CLOSED);
      return (await deps.workflow?.positions.restore(project, actor, move.seq, reason, stamp)) ===
        "already"
        ? "already"
        : "done";
    },
  };
}
