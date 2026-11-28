import {
  type AgentKind,
  type EndReason,
  encodeUtf8,
  isRunnerEnd,
  oneLine,
  REASON_LIMIT,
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
import type { Dispatch, DispatchDeps, LaunchAnswer } from "./dispatch-model.ts";
import { endTree } from "./dispatch-tree.ts";
import { Conflict, Forbidden, LodgeError, NotFound } from "./errors.ts";
import type { Placement } from "./placements.ts";
import { type Actor, agent } from "./ports.ts";
import { openItemFor, type StartWaitReason } from "./start-items.ts";

export type { Dispatch, LaunchAnswer } from "./dispatch-model.ts";

const REPLY_LIMIT = 256 * 1024;
const EXITS_KEPT = 4096;

// A reason from a runner, rebuilt field by field: an agent's text cleaned to one bounded line, null
// when blank, and a runner code only from the set.
function cleanedReason(reason: EndReason | null): EndReason | null {
  if (reason?.by === "runner")
    return isRunnerEnd(reason.code) ? { by: "runner", code: reason.code } : null;
  const text = reason === null ? "" : oneLine(reason.text).slice(0, REASON_LIMIT).trim();
  return text === "" ? null : { by: "agent", text };
}
// A session's reply as its thread holds it: lodge's sentence in place of one over 256 KiB.
function replyBody(text: string): string {
  const size = encodeUtf8(text).length;
  return size > REPLY_LIMIT
    ? `lodge left out a reply of ${size} bytes, since a reply holds at most 256 KiB.`
    : text;
}
export function dispatcher(deps: DispatchDeps): Dispatch {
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
  async function decide(
    project: string,
    asker: Actor,
    task: Task,
    kind: AgentKind,
    subject: string | null,
  ): Promise<LaunchAnswer> {
    const verdict = await deps.rules(project)(asker, task, kind);
    if (verdict.kind === "refused") return verdict;
    const limit = await overLimit(deps, project, verdict, null);
    if (limit) return limit;
    const { starter, root } = verdict;
    const wait = async (reason: StartWaitReason): Promise<LaunchAnswer> => {
      if (subject !== null)
        return refused(`a start that waits keeps no subject; launch it on ${task.id} instead`);
      const request = { task: task.id, agent: kind, starter, root, reason };
      return { kind: "waiting", item: await deps.items.wait(project, request), reason };
    };
    if (verdict.machine === null) return wait("no-runner");
    if (verdict.hold) return wait("held");
    const machine = verdict.machine;
    const b = { project, actor: asker, task: task.id, agent: kind, subject, verdict, machine };
    return begin(deps, { ...b, flag: verdict.flag }, exitOf);
  }
  async function rootOf(actor: Actor, project: string, task: string): Promise<string> {
    if (actor.kind === "person" || actor.session === null) return task;
    return (await deps.placements.ofSession(project, actor.session.id))?.root ?? task;
  }
  async function placedOn(machine: string, session: string) {
    return (await deps.placements.liveOn(machine)).find((l) => l.placement.session === session);
  }
  return {
    async launch(actor, given) {
      const request = checkedRequest(actor, given);
      const { project } = request;
      const root = await rootOf(actor, project, request.task);
      return inChain(project, root, async () => {
        const task = await launchable(deps, project, request.task, request.seen);
        if (!("id" in task)) return task;
        return decide(project, actor, task, request.agent, request.subject);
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
        const verdict = await deps.rules(project)(asker, task, item.agent);
        if (verdict.kind === "refused") return verdict;
        const limit = await overLimit(deps, project, verdict, id);
        if (limit) return limit;
        if (verdict.machine === null)
          return refused(
            `no runner of ${item.person}'s with ${item.agent} is online; start one, then launch again`,
          );
        if (!(await deps.items.close(project, id, "launched", actor)))
          throw new NotFound(`no open start item ${id} in project ${project}`);
        const machine = verdict.machine;
        return begin(
          deps,
          {
            project,
            actor: asker,
            task: task.id,
            agent: item.agent,
            subject: null,
            verdict,
            machine,
            flag: false,
          },
          exitOf,
        );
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
      if (found === null || text.trim() === "" || exits.has(`${found.project}\n${session}`)) return;
      const { project, placement } = found;
      const own = agent(null, { id: session, task: placement.task });
      await deps.write(project, own, placement.thread, null, session, replyBody(text));
    },
    // The text is the hook's, so it is cleaned before it is bounded.
    async cloudReply(project, { claudeSession, text }) {
      const placement = await deps.placements.ofCloud(project, claudeSession);
      if (placement === null) return null;
      const { session, task, thread, machine } = placement;
      const cleaned = suppliedLines(text).join("\n");
      if (cleaned.trim() !== "")
        await deps.write(
          project,
          agent(null, { id: session, task }),
          thread,
          null,
          session,
          replyBody(cleaned),
        );
      return { session, machine };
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
