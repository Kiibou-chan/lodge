import {
  type Actor,
  AddOutcome,
  type AgentToken,
  ALLOW_ALL,
  agent,
  dispatcher,
  launchRuns,
  NotFound,
  type OnlineMachine,
  type Placement,
  person,
  type RunnerHub,
  type StartAnswer,
  type StepRunDeps,
  startRules,
  type Written,
  written,
} from "#app";
import { type AgentKind, checkResult, type Raises, type Start, type Task } from "#core";
import { MemoryPlacements, MemoryStartsSettings } from "./placement-fakes.ts";
import { MemoryRuns } from "./run-fakes.ts";
import { MemoryStartItems } from "./start-fakes.ts";
import { CHILD, GRANDCHILD, LAPTOP, OTHER, placement, ROOT, SESSION, task } from "./start-world.ts";

export const ADA = person("ada");
export const BRIEF = "The brief of the task";
// A runner that records what it is asked and answers each start as `answer` says.
class FakeHub implements RunnerHub {
  machines: readonly OnlineMachine[] = [LAPTOP];
  readonly starts: { machine: string; start: Start }[] = [];
  readonly stops: [string, string][] = [];
  readonly says: [string, string][] = [];
  answer: (start: Start) => Promise<StartAnswer> = async (start) => ({
    kind: "started",
    mode: start.mode,
    cloud: start.agent === "cloud" ? "session_abc" : null,
  });
  online(who: string): readonly OnlineMachine[] {
    return this.machines.filter((m) => m.person === who);
  }
  start(machine: string, start: Start): Promise<StartAnswer> {
    this.starts.push({ machine, start });
    return this.answer(start);
  }
  say(machine: string, session: string): boolean {
    this.says.push([machine, session]);
    return true;
  }
  stop(machine: string, session: string): boolean {
    this.stops.push([machine, session]);
    return true;
  }
}
interface WrittenMessage {
  readonly project: string;
  readonly actor: Actor;
  readonly ref: string;
  readonly raises: Raises | null;
  readonly by: string;
  readonly text: string;
}
// Project "work": ROOT, its CHILD (created by SESSION), GRANDCHILD under CHILD, and OTHER, all
// ada's; SESSION is a live claude-code session in default mode on ROOT, on ada's laptop.
export async function dispatchWorld(
  steps: StepRunDeps = { gate: ALLOW_ALL, workflow: null, facts: null },
) {
  const tasks: Task[] = [
    task(ROOT, null),
    task(CHILD, ROOT),
    task(GRANDCHILD, CHILD),
    task(OTHER, null),
  ];
  const creators = new Map<string, string | null>([
    [CHILD, SESSION],
    [GRANDCHILD, "r-k1d000"],
  ]);
  const taskPort = { tasks: async () => tasks };
  const memoryRuns = new MemoryRuns();
  const placements = new MemoryPlacements((session) => memoryRuns.hasEnded(session));
  const starts = new MemoryStartsSettings();
  const items = new MemoryStartItems(taskPort);
  const hub = new FakeHub();
  const revoked: string[] = [];
  let minted = 0,
    draws = 0;
  const runs = launchRuns({
    runs: memoryRuns,
    ids: {
      entropy: () => {
        draws += 1;
        return new Uint8Array([draws, 1, 2, 3, 4, 5, 6, 7]);
      },
    },
    mint: (session, on) => {
      minted += 1;
      const token: AgentToken = {
        id: `t-${String(minted).padStart(6, "0")}`,
        project: "work",
        role: null,
        label: `session ${session} on ${on}`,
        issued: "2026-10-29T09:30:00+01:00",
        revoked: null,
        session: { id: session, task: on },
        mintedBy: null,
      };
      return { token, hash: `hash-${minted}`, secret: `lodge_secret${minted}` };
    },
    revoke: async (id) => {
      if (revokeFails) throw new Error("the token store is gone");
      revoked.push(id);
      return true;
    },
  });
  const seen = new Map<string, number>();
  const messages: WrittenMessage[] = [];
  const closedThreads: { project: string; thread: string; text: string }[] = [];
  const asked: { actor: Actor; task: string; agent: AgentKind }[] = [];
  let threads = 0;
  let writeFails = false,
    revokeFails = false,
    brief = BRIEF;
  const rules = startRules(
    {
      placements,
      starts,
      tasks: { creator: async (_project, id) => creators.get(id) ?? null },
      online: (who) => hub.online(who),
    },
    "work",
  );
  const dispatch = dispatcher({
    hub,
    starts,
    placements,
    items,
    rules: () => async (actor, on, kind, only) => {
      asked.push({ actor, task: on.id, agent: kind });
      return rules(actor, on, kind, only);
    },
    steps,
    runs: { ...runs, all: memoryRuns.runs.bind(memoryRuns) },
    brief: async () => brief,
    tasks: () => ({
      show: async (id) => {
        const found = tasks.find((t) => t.id === id);
        if (!found) throw new NotFound(`no task named ${id}`);
        return { task: found, children: tasks.filter((t) => t.parent === id) };
      },
    }),
    lastEvent: async (_project, id) => seen.get(id) ?? 0,
    write: async (project, actor, ref, raises, by, text): Promise<Written> => {
      if (writeFails) throw new Error("the store is gone");
      messages.push({ project, actor, ref, raises, by, text });
      threads += 1;
      return written({
        ids: [`q-thrd0${threads}`],
        outcome: AddOutcome.PUBLISHED,
        check: checkResult([], []),
      });
    },
    close: async (project, thread, text) => {
      closedThreads.push({ project, thread, text });
    },
  });
  await placements.place("work", placement({ session: SESSION }));
  await memoryRuns.start(
    "work",
    ADA,
    { change: "started", id: SESSION, task: ROOT, agent: "claude-code", token: "t-root00" },
    { token: { ...tokenOf(SESSION, ROOT) }, hash: "hash-root" },
  );
  return {
    dispatch,
    hub,
    placements,
    starts,
    items,
    runs: memoryRuns,
    revoked,
    tasks,
    seen,
    messages,
    closedThreads,
    asked,
    failWrites: () => {
      writeFails = true;
    },
    failRevokes: () => {
      revokeFails = true;
    },
    setBrief: (text: string) => {
      brief = text;
    },
    // A live session placed in SESSION's chain.
    async placeLive(fields: Partial<Placement> & { session: string }) {
      await placements.place("work", placement(fields));
      await memoryRuns.start(
        "work",
        ADA,
        {
          change: "started",
          id: fields.session,
          task: fields.task ?? ROOT,
          agent: fields.kind ?? "claude-code",
          token: `t-${fields.session.slice(2)}`,
        },
        { token: tokenOf(fields.session, fields.task ?? ROOT), hash: `hash-${fields.session}` },
      );
    },
  };
}
function tokenOf(session: string, on: string): AgentToken {
  return {
    id: `t-${session.slice(2)}`,
    project: "work",
    role: null,
    label: `session ${session}`,
    issued: "2026-10-29T09:30:00+01:00",
    revoked: null,
    session: { id: session, task: on },
    mintedBy: null,
  };
}
export type DispatchWorld = Awaited<ReturnType<typeof dispatchWorld>>;
export const AS_SESSION = agent(null, { id: SESSION, task: ROOT });
export function request(on: string, kind: AgentKind, seen: number | null = 0) {
  return { project: "work", task: on, agent: kind, subject: null, seen };
}
// A promise and the function that settles it, for a start the test answers later.
export function later<T>(): { promise: Promise<T>; settle: (value: T) => void } {
  let settle: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}
export { CHILD, GRANDCHILD, OTHER, ROOT, SESSION };
