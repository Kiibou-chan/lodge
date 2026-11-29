import {
  type AgentKind,
  type EndReason,
  isRunnerEnd,
  oneLine,
  REASON_LIMIT,
  replyBody,
  suppliedLines,
  type Task,
} from "#core";
import {
  begin,
  checkedRequest,
  checkedSeen,
  launchable,
  overLimit,
  refused,
} from "./dispatch-launch.ts";
import type { Dispatch, DispatchDeps, LaunchAnswer, LaunchRequest } from "./dispatch-model.ts";
import { endTree } from "./dispatch-tree.ts";
import { Conflict, Forbidden, LodgeError, NotFound } from "./errors.ts";
import { lodgeStart } from "./lodge-starts.ts";
import type { Placement } from "./placements.ts";
import { type Actor, agent } from "./ports.ts";
import { openItemFor, type StartWaitReason } from "./start-items.ts";
import type { StartVerdict } from "./start-rules.ts";
import { gated, placing, type StepFor, stepOf } from "./step-runs.ts";
import type { StepStart } from "./workflow-ports.ts";

export type { Dispatch, LaunchAnswer } from "./dispatch-model.ts";

const EXITS_KEPT = 4096;
type Allowed = Extract<StartVerdict, { kind: "allowed" }>;

// A reason from a runner, rebuilt field by field: an agent's text cleaned to one bounded line, null
// when blank, and a runner code only from the set.
function cleanedReason(reason: EndReason | null): EndReason | null {
  if (reason?.by === "runner")
    return isRunnerEnd(reason.code) ? { by: "runner", code: reason.code } : null;
  const text = reason === null ? "" : oneLine(reason.text).slice(0, REASON_LIMIT).trim();
  return text === "" ? null : { by: "agent", text };
}
export function dispatcher(deps: DispatchDeps): Dispatch & {
  enterStep(project: string, task: string, restored?: boolean): Promise<LaunchAnswer | null>;
} {
  // A session's reply, cleaned and bounded, written in its thread as the session; blank writes none.
  async function writeReply(project: string, placement: Placement, text: string): Promise<void> {
    const cleaned = suppliedLines(text).join("\n");
    if (cleaned.trim() === "") return;
    const own = agent(null, { id: placement.session, task: placement.task });
    await deps.write(project, own, placement.thread, null, placement.session, replyBody(cleaned));
  }
  const chains = new Map<string, Promise<unknown>>();
  // Runs work after every earlier work of the same project and root task has settled.
  function inChain<T>(project: string, root: string, work: () => Promise<T>): Promise<T> {
    const key = `${project}\n${root}`;
    const next = (chains.get(key) ?? Promise.resolve()).then(work, work);
    const settled = next.then(
      () => undefined,
      () => undefined,
    );
    chains.set(key, settled);
    void settled.then(() => {
      if (chains.get(key) === settled) chains.delete(key);
    });
    return next;
  }
  const tree = { ...deps, endRun: deps.runs.endRun };
  // The tree of a session that ended by itself, ended by lodge in its root's chain, after any
  // launch in flight there; the named session's own process is stopped only when stopNamed, and
  // reason, the agent's own, goes on the named session's run only.
  function endIn(
    project: string,
    named: Placement,
    stopNamed = false,
    reason: EndReason | null = null,
  ) {
    return inChain(project, named.root, () =>
      endTree(tree, project, named, null, "ended", stopNamed, reason),
    );
  }
  // Sessions whose runner reported their exit, or whose start lodge gave up, newest last; a reply
  // after either is dropped.
  const exits = new Set<string>();
  function exitOf(project: string, session: string) {
    exits.add(`${project}\n${session}`);
    for (const old of exits) {
      if (exits.size <= EXITS_KEPT) break;
      exits.delete(old);
    }
  }
  // Step 4's rule, the chain's limit, and for a step run its gate, in that order: the verdict and
  // the start the gate allowed, or the refusal.
  async function allowed(
    project: string,
    asker: Actor,
    task: Task,
    kind: AgentKind,
    run: StepFor | null,
    accepting: string | null,
  ): Promise<LaunchAnswer | { readonly verdict: Allowed; readonly start: StepStart | null }> {
    const verdict = await deps.rules(project)(asker, task, kind, run?.only ?? null);
    if (verdict.kind === "refused") return verdict;
    const limit = await overLimit(deps, project, verdict, accepting);
    if (limit) return limit;
    if (run === null) return { verdict, start: null };
    const start = await gated(
      deps.steps,
      deps.placements,
      { project, actor: asker, task },
      run,
      verdict,
    );
    return typeof start === "string" ? refused(start) : { verdict, start };
  }
  async function placed(project: string, task: Task, run: StepFor | null) {
    const show = async (id: string) => (await deps.tasks(project).show(id)).task;
    return placing(deps.steps, project, task, run, show);
  }
  async function decide(
    project: string,
    asker: Actor,
    task: Task,
    request: LaunchRequest,
  ): Promise<LaunchAnswer> {
    const { agent: kind, subject, step = null } = request;
    if (step !== null && asker.kind === "agent") {
      const rule = await deps.rules(project)(asker, task, kind, null);
      if (rule.kind === "refused") return rule;
    }
    const run = step === null ? null : await stepOf(deps.steps, project, task, step, kind);
    if (typeof run === "string") return refused(run);
    const allow = await allowed(project, asker, task, kind, run, null);
    if ("kind" in allow) return allow;
    const { verdict, start } = allow;
    const { starter, root } = verdict;
    const wait = async (reason: StartWaitReason): Promise<LaunchAnswer> => {
      if (subject !== null)
        return refused(`a start that waits keeps no subject; launch it on ${task.id} instead`);
      const named = { step: run?.step ?? null, role: run?.role ?? null };
      const item = { task: task.id, agent: kind, starter, root, reason, ...named };
      return { kind: "waiting", item: await deps.items.wait(project, item), reason };
    };
    if (verdict.machine === null) return wait("no-runner");
    if (verdict.hold) return wait("held");
    const { machine, flag } = verdict;
    const b = { project, actor: asker, task: task.id, agent: kind, subject, verdict, machine };
    return begin(deps, { ...b, flag, start, ...(await placed(project, task, run)) }, exitOf);
  }
  // The actor a launch asks as: a session as its run, whose role a step run holds.
  async function askerOf(actor: Actor, project: string): Promise<Actor> {
    if (actor.kind !== "agent" || actor.session === null) return actor;
    const run = await deps.runs.runOf(project, actor.session.id);
    return run === null ? actor : agent(run.role, actor.session);
  }
  async function rootOf(actor: Actor, project: string, task: string): Promise<string> {
    if (actor.kind === "person" || actor.session === null) return task;
    return (await deps.placements.ofSession(project, actor.session.id))?.root ?? task;
  }
  async function placedOn(machine: string, session: string) {
    return (await deps.placements.liveOn(machine)).find((l) => l.placement.session === session);
  }
  return {
    enterStep: (project, task, restored = false) =>
      inChain(project, task, () => lodgeStart(deps, project, task, exitOf, null, restored)),
    async launch(actor, given) {
      const request = checkedRequest(actor, given);
      const { project } = request;
      const root = await rootOf(actor, project, request.task);
      return inChain(project, root, async () => {
        const task = await launchable(deps, project, request.task, request.seen);
        if (!("id" in task)) return task;
        return decide(project, await askerOf(actor, project), task, request);
      });
    },
    async acceptStart(actor, project, id, seen) {
      checkedSeen(actor, seen);
      const first = await openItemFor(deps.items, project, actor, id);
      if (first.kind !== "start")
        throw new Conflict(`${id} has started; confirm it or stop its session`);
      return inChain(project, first.root, async () => {
        const item = await openItemFor(deps.items, project, actor, id);
        const task = await launchable(deps, project, item.task, seen);
        if (!("id" in task)) return task;
        if (task.assignee !== item.person)
          return refused(`${task.id} is now assigned to ${task.assignee}; dismiss this start`);
        if (item.starter === "lodge")
          return (
            (await lodgeStart(deps, project, item.task, exitOf, { item, actor })) ??
            refused("this step no longer offers a start")
          );
        let asker = actor;
        if (item.starter !== "person") {
          const run = await deps.runs.runOf(project, item.starter);
          const placed = await deps.placements.ofSession(project, item.starter);
          if (run === null || run.ended || !placed?.live) {
            await deps.items.close(project, id, "ended", actor);
            return refused(`session ${item.starter}, which asked for this start, has ended`);
          }
          asker = agent(run.role, { id: item.starter, task: run.task });
        }
        const run =
          item.step === null
            ? null
            : await stepOf(deps.steps, project, task, item.step, item.agent);
        if (typeof run === "string") return refused(`${run}; dismiss this start`);
        if (run !== null && run.role !== item.role)
          return refused(`step ${run.step} is now acted by ${run.role}; dismiss this start`);
        const allow = await allowed(project, asker, task, item.agent, run, id);
        if ("kind" in allow) return allow;
        const { verdict, start } = allow;
        if (verdict.machine === null)
          return refused(
            `no runner of ${item.person}'s with ${item.agent} is online; start one, then launch again`,
          );
        const place = await placed(project, task, run);
        if (!(await deps.items.close(project, id, "launched", actor)))
          throw new NotFound(`no open start item ${id} in project ${project}`);
        const { machine } = verdict;
        const b = { project, actor: asker, task: task.id, agent: item.agent, subject: null };
        return begin(deps, { ...b, verdict, machine, flag: false, start, ...place }, exitOf);
      });
    },
    async stop(actor, project, session) {
      if (actor.kind === "agent" && actor.session === null)
        throw new Forbidden("a project token stops no session");
      const named = await deps.placements.ofSession(project, session);
      if (named === null) throw new NotFound(`no session named ${session} in project ${project}`);
      if (actor.kind === "agent" && actor.session !== null) {
        const below = await deps.placements.below(project, actor.session.id);
        if (!below.some((p) => p.session === session))
          throw new Forbidden(`session ${actor.session.id} stops only the sessions below it`);
      }
      return inChain(project, named.root, async () => {
        const now = await deps.placements.ofSession(project, session);
        if (!now?.live) return [];
        return endTree(tree, project, now, actor, "stopped", true);
      });
    },
    async sessionEnded(project, session) {
      const named = await deps.placements.ofSession(project, session);
      if (named !== null) await endIn(project, named, !exits.has(`${project}\n${session}`));
    },
    async welcome(machine, live) {
      for (const { project, placement } of await deps.placements.liveOn(machine))
        if (placement.kind !== "cloud" && !live.includes(placement.session))
          await endIn(project, placement);
      return (await deps.placements.liveOn(machine)).flatMap(({ placement: p }) =>
        p.kind !== "cloud" && live.includes(p.session) ? [p.session] : [],
      );
    },
    async placedOn(machine, session) {
      return (await placedOn(machine, session)) !== undefined;
    },
    async reply(machine, session, text) {
      const found = await deps.placements.onMachine(machine, session);
      if (found === null || exits.has(`${found.project}\n${session}`)) return;
      await writeReply(found.project, found.placement, text);
    },
    async cloudReply(project, { claudeSession, text }) {
      const placement = await deps.placements.ofCloud(project, claudeSession);
      if (placement === null) return null;
      await writeReply(project, placement, text);
      return { session: placement.session, machine: placement.machine };
    },
    async relayed(machine, session, upTo) {
      if (!Number.isSafeInteger(upTo) || upTo < 0)
        throw new LodgeError("a relayed position is a whole number");
      const found =
        (await placedOn(machine, session)) ??
        (await deps.placements.liveCloud()).find((l) => l.placement.session === session);
      if (found && upTo > found.placement.relayed && !exits.has(`${found.project}\n${session}`))
        await deps.placements.relayedUpTo(found.project, session, upTo);
    },
    async exited(machine, session, _code, reason) {
      const found = await deps.placements.onMachine(machine, session);
      if (found === null || found.placement.kind === "cloud") return;
      exitOf(found.project, session);
      await endIn(found.project, found.placement, false, cleanedReason(reason));
    },
    // The relay sends again from the placement's `relayed`, which a decline leaves where it is.
    async declined() {},
    async lost() {},
  };
}
