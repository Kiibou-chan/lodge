// The project chats of the prototype: each a list of messages and calls. The session's side is
// made up unless a real one is started; what its calls write and what its proposals make are
// real records and tasks.

import { buildingOf, buildThread } from "../../shared/building.ts";
import { wokenBy } from "../../shared/buildWake.ts";
import { planningOf } from "../../shared/plans.ts";
import { runOf } from "../../shared/run.ts";
import { takenBackIn, visible } from "../../shared/takeback.ts";
import type { Noted } from "../debug/types.ts";
import type { Followed } from "../preferences/types.ts";
import { questionAct } from "../questions/calls.ts";
import type { ProjectRows } from "../rows.ts";
import type { Seeder } from "../seed/agent.ts";
import { talkAct } from "../talk/calls.ts";
import type { TalkCheck, TalkMissed } from "../talk/check.ts";
import { talkDesk } from "../talk/desk.ts";
import { talkEnding } from "../talk/ending.ts";
import type { Seat } from "../talk/seat.ts";
import type { BuildHands } from "./buildCalls.ts";
import { sessionCalls } from "./calls.ts";
import type { Checkers } from "./checkers.ts";
import { turnChecks } from "./checks.ts";
import { notYet } from "./guard.ts";
import { waitingRecords } from "./held.ts";
import { waitingParts } from "./heldParts.ts";
import { historyOf } from "./history.ts";
import { askInstead } from "./instead.ts";
import type { Judge } from "./judge.ts";
import type { ChatKeep } from "./keep.ts";
import { type ChatLog, chatLog, threadKey, threadOf } from "./log.ts";
import { needKindAct } from "./needKind.ts";
import { offerAct } from "./offers.ts";
import { partsRead } from "./partsRead.ts";
import { passCall } from "./passing.ts";
import type { PlanJudge } from "./planJudge.ts";
import { acceptPlan } from "./planning.ts";
import { chatOf } from "./points.ts";
import { proposalQueue } from "./proposalQueue.ts";
import { rewind } from "./rewind.ts";
import { planned, pointsOf, recordsOf, roadmapAct } from "./roadmap.ts";
import { partAgain } from "./rounds.ts";
import { takenInstead } from "./takenInstead.ts";
import { termAct } from "./termCalls.ts";
import { termsRead } from "./termRead.ts";
import { chatTurns, type RunTurn } from "./turns.ts";
import type { Answer, Chat, ChatEvent, Fresh, LookUp } from "./types.ts";
import { takeBack, undos, wayBack } from "./undo.ts";

const AGENT = "claude-code";
// The status of a plan's chat while the session in her seat answers in its talk.
const SEAT_ANSWERS = "The session in your seat is answering";
// How many sessions work at the same time, in all chats together.
const AT_ONCE = 3;
// The local date, as a new project's default name carries it.
const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "");
const today = () => new Date().toLocaleDateString("sv");

interface Deps {
  // The calls of a project the desk may write to; an imported project has none.
  readonly seeders: Map<string, Seeder>;
  readonly create: (name: string) => Promise<Seeder>;
  readonly rename: (project: string, label: string) => void;
  readonly label: (project: string) => string | undefined;
  readonly rows: ProjectRows;
  readonly keep: ChatKeep;
  // An operation as the person; null where the server refuses it.
  readonly person: (operation: string, body: Record<string, unknown>) => Promise<unknown>;
  readonly runTurn?: RunTurn | undefined;
  // What the coordinator of a plan's build does in the project's build.
  readonly build?: BuildHands | undefined;
  // Told what a real session's turn starts with and puts out, for the debug view.
  readonly traced?: ((project: string, entry: Noted) => void) | undefined;
  // Told of a project made here, and of one that was renamed.
  readonly created?: (project: string) => Promise<void>;
  readonly moved?: (from: string, to: string) => Promise<void>;
  // Checks a roadmap before a real session's proposal of it reaches the person.
  readonly judge?: Judge | undefined;
  readonly planJudge?: PlanJudge | undefined;
  // The session in the author's seat of a plan's talks, and the check beside each answer.
  readonly seat?: Seat | undefined;
  readonly talkCheck?: TalkCheck | undefined;
  readonly talkMissed?: TalkMissed | undefined;
  // Check what a session writes in a turn; without them nothing of it is checked.
  readonly checkers?: Checkers | undefined;
  // The person's working preferences: those in force in a project, and keeping a new one.
  readonly preferences?:
    | {
        readonly inForce: (project: string) => readonly Followed[];
        readonly add: (text: string, scope: string) => Promise<unknown>;
      }
    | undefined;
}
type Proposal = Extract<ChatEvent, { tool: "propose" }>;
const calls = <T extends string>(log: ChatLog, tool: T) =>
  log.events.filter(
    (event): event is Extract<ChatEvent, { tool: T }> =>
      event.kind === "call" && event.tool === tool,
  );
const unanswered = (log: ChatLog) => {
  // A proposal that was taken back waits for nothing.
  const answered = new Set<string>(takenBackIn(log.events).hidden);
  for (const event of log.events) {
    if (event.kind !== "call") continue;
    if (event.tool === "answer" || event.tool === "retract") answered.add(event.proposal);
    if (event.tool === "reopen") answered.delete(event.proposal);
  }
  return calls(log, "propose").filter((proposal) => !answered.has(proposal.id));
};

export function chatDesk(deps: Deps, initial: readonly ChatLog[]) {
  const logs = new Map(initial.map((log) => [log.project, log]));
  const checks = turnChecks(deps.checkers, deps.traced);
  const turns = chatTurns({
    ...deps,
    ended: (log) => session.ended(log),
    over: (log) => {
      advance(logOf(log.project));
      void talk.after(log);
    },
  });
  const talk = talkDesk({
    seeders: deps.seeders,
    label: deps.label,
    seat: deps.seat,
    check: deps.talkCheck,
    busy: (log) => turns.status(log.key) !== undefined,
    start: (log) => turns.start(log, ""),
  });
  const session = sessionCalls({
    ...deps,
    talkEnd: talkEnding(deps.talkMissed, deps.label),
    turns,
    checks,
    preferences: deps.preferences?.inForce,
    accept: (log, proposal) => answer(log, proposal, true, "session"),
    pass: (log, body) => {
      const passed = passCall(logOf(log.project), log, body);
      if (passed) turns.start(passed.arrives, "");
      return passed?.result;
    },
  });
  // The projects made here, whose chats are kept between runs.
  const made = new Set<string>();
  // The write of each chat that runs or ran last, and why the last write of a chat failed.
  const writing = new Map<string, Promise<void>>();
  const unsaved = new Map<string, string>();
  // The earlier names of projects that a rename moved, each with the name it has now.
  const moved = new Map<string, string>();
  const nameOf = (project: string) => moved.get(project) ?? project;
  const logOf = (asked: string) => {
    const project = nameOf(asked);
    const kept = logs.get(project) ?? chatLog(project);
    logs.set(project, kept);
    return kept;
  };
  const save = async (project: string) => {
    const log = logs.get(project);
    if (!log) return;
    await deps.keep.save({
      project,
      label: deps.label(project) ?? null,
      log: log.kept(),
      rows: await deps.rows.take(project),
    });
  };
  // Writes a kept chat to its file after a change: one write of a chat after the other, and no
  // timer between the change and the write.
  const touched = (project: string): Promise<void> => {
    if (!made.has(project)) return Promise.resolve();
    const written = (writing.get(project) ?? Promise.resolve())
      .then(() => save(project))
      .then(
        () => void unsaved.delete(project),
        (error: unknown) => {
          // A chat that is not written is lost at the next start, so the page says so.
          unsaved.set(project, error instanceof Error ? error.message : String(error));
          console.error(`lodge prototype: the chat of ${project} was NOT saved:`, error);
        },
      );
    writing.set(project, written);
    return written;
  };
  // The chats of a project in which a turn runs: the project's own is null.
  const working = (log: ChatLog, threads: readonly (string | null)[]) =>
    threads.some((thread) => turns.status(threadKey(log.project, thread)) !== undefined);
  const everyThread = (log: ChatLog) => [null, ...log.threads.keys()];
  // What each plan's own chat is doing, where a turn runs in it or the seat answers.
  const threadsOf = (log: ChatLog) =>
    Object.fromEntries(
      [...log.threads.keys()].flatMap((thread) => {
        const key = threadKey(log.project, thread);
        const status = turns.status(key);
        if (status !== undefined) return [[thread, { status, turn: turns.progress(key) }]];
        // No turn runs while the session in her seat answers, and the chat is at work all the same.
        const since = talk.answering(key);
        return since === undefined
          ? []
          : [[thread, { status: SEAT_ANSWERS, turn: { since, steps: [] } }]];
      }),
    );
  const view = (log: ChatLog): Chat => {
    const status = turns.status(log.project);
    const waits = unanswered(log).filter((proposal) => proposal.thread === undefined).length;
    return {
      project: log.project,
      agent: AGENT,
      events: visible(log.events),
      threads: threadsOf(log),
      seen: [...log.seen],
      // The person's events the chat can go back to.
      rewindable: [...log.marks.keys()],
      ...(unsaved.has(log.project) ? { unsaved: true } : {}),
      ...(status !== undefined
        ? { state: "working", status, turn: turns.progress(log.project) }
        : waits > 0
          ? {
              state: "asks",
              status: `${waits} ${waits === 1 ? "proposal" : "proposals"} waiting for your answer`,
            }
          : { state: "idle", status: "Ready" }),
    };
  };

  const markFor = async (log: ChatLog) => ({
    approvalTasks: log.taskLinks(),
    project: log.project,
    label: deps.label(log.project) ?? null,
    rows: await deps.rows.take(log.project),
  });

  // Puts what the person wrote, with the project's rows as they were before it, and starts the
  // turn that answers it.
  const hears = async (log: ChatLog, event: Parameters<ChatLog["put"]>[0], text: string) => {
    const mark = deps.seeders.has(log.project) ? await markFor(log) : null;
    const put = log.put(event);
    if (mark) log.marks.set(put.id, mark);
    turns.start(log, text);
    return {};
  };
  const respond = (log: ChatLog, answers: readonly Answer[]) => {
    const points = new Map(calls(log, "open-point").map((point) => [point.id, point.text]));
    const given = answers.filter((answer) => points.has(answer.point) && answer.text.trim() !== "");
    // Each answer goes to the chat its point was asked in.
    const asked = new Map(calls(log, "open-point").map((point) => [point.id, chatOf(log, point)]));
    const threads = [...new Set(given.map((answer) => asked.get(answer.point) ?? null))];
    return Promise.all(
      threads.map((thread) => {
        const own = given.filter((answer) => (asked.get(answer.point) ?? null) === thread);
        return hears(
          threadOf(log, thread),
          { kind: "call", by: "person", tool: "respond", answers: own },
          own[0]?.text ?? "",
        );
      }),
    ).then(() => ({}));
  };
  // The last state of each plan's chat in which a turn was started for it without her asking.
  const tried = new Map<string, string>();
  // Starts a turn in the chat of each plan whose next task nothing holds back, up to as many as
  // work at once. A plan whose last such turn left its task as it was waits for her.
  const advance = (base: ChatLog) => {
    if (!deps.runTurn || !deps.seeders.has(base.project)) return;
    const planning = planningOf(base.events);
    for (const plan of planning.plans) {
      if (turns.running() >= AT_ONCE) return;
      const next = runOf(planning, plan.of)?.next;
      if (next?.state !== "doing") continue;
      const log = threadOf(base, plan.of);
      if (turns.status(log.key) !== undefined) continue;
      void talk.after(log);
      if (talk.waits(log)) continue;
      const written =
        next.level === "plan"
          ? plan.steps.length > 0
          : next.level === "questions"
            ? planning.questions(plan.of).stage
            : plan[next.level].state;
      const state = `${next.level}:${written}`;
      if (tried.get(log.key) === state) continue;
      tried.set(log.key, state);
      turns.start(log, "");
    }
  };
  // The name a label makes for a project, which no other project has; empty where it makes none.
  // A project that already has the label's name keeps it.
  const freeName = (base: string, own?: string, reclaim = false) => {
    const taken = (name: string) =>
      deps.seeders.has(name) || (moved.has(name) && !(reclaim && moved.get(name) === own));
    let name = base;
    for (let n = 2; name !== own && taken(name); n += 1) name = `${base}-${n}`;
    return name;
  };
  // Gives a project another name, with everything it holds. The server has no rename, since a
  // project's name is its key: the project is made anew under the new name and its rows are
  // moved over. Answers with the name it has afterwards.
  const move = async (log: ChatLog, name: string) => {
    const old = log.project;
    if (!deps.seeders.has(old) || name === "" || name === old || deps.seeders.has(name)) return old;
    await writing.get(old);
    const destination = await deps.rows.take(name);
    const seeder = await deps.create(name);
    try {
      await deps.rows.move(old, name);
    } catch (error) {
      // A new destination has seed rows until the move replaces them.
      if (Object.values(destination).every((rows) => rows.length === 0)) {
        try {
          await deps.rows.put(name, {});
        } catch (cleanup) {
          throw new AggregateError(
            [error, cleanup],
            "The move failed and its destination could not be cleared.",
          );
        }
      }
      throw error;
    }
    deps.seeders.set(name, seeder);
    deps.seeders.delete(old);
    logs.set(name, chatLog(name, log.kept()));
    logs.delete(old);
    for (const [earlier, now] of moved) if (now === old) moved.set(earlier, name);
    moved.delete(name);
    moved.set(old, name);
    await deps.moved?.(old, name);
    if (made.delete(old)) {
      made.add(name);
      await writing.get(old);
      unsaved.delete(old);
      await deps.keep.drop(old);
      await touched(name);
    }
    return name;
  };
  // Runs the operation a proposal names; answers with the ID of what it made.
  const carryOut = async (log: ChatLog, proposal: Proposal): Promise<string | null> => {
    // A plan's go is carried out where it is answered, since it makes a task for each step.
    if (proposal.operation === "plan") return null;
    if (proposal.operation === "project-rename") {
      const name = await move(log, freeName(slug(proposal.value), log.project));
      deps.rename(name, proposal.value);
      return null;
    }
    // The parts are in the chat's list already; her yes is what puts them on the roadmap.
    // A contract and a shape of the code are in the list as well.
    if (["roadmap", "contract", "shape"].includes(proposal.operation)) return null;
    const seeder = deps.seeders.get(log.project);
    if (!seeder)
      throw new Error(
        "This prototype cannot create a plan in this project. Create it in a new project instead.",
      );
    const task = await seeder.agent("task-new", {
      title: proposal.value,
      text: proposal.text,
      kind: "plan",
      assignee: seeder.w.person,
    });
    return task["id"] as string;
  };
  const queue = proposalQueue();
  const answering = new Set<string>();
  const exclusive = <T>(log: ChatLog, change: (current: ChatLog) => Promise<T>) =>
    queue.run(log.project, async () => {
      const current = logOf(log.project);
      answering.add(current.project);
      try {
        return await change(current);
      } finally {
        answering.delete(current.project);
      }
    });
  const answer = (log: ChatLog, id: string, accept: boolean, by: "person" | "session" = "person") =>
    exclusive(log, (current) => answerProposal(current, id, accept, by));
  const checkRevision = (log: ChatLog, proposal: Proposal) => {
    if (
      ["contract", "plan", "shape"].includes(proposal.operation) &&
      !planningOf(log.events).currentProposal(proposal.id)
    )
      throw new Error("The proposal has changed. Ask the planning session for a fresh proposal.");
  };
  const answerProposal = async (
    log: ChatLog,
    id: string,
    accept: boolean,
    by: "person" | "session" = "person",
  ) => {
    const proposal = unanswered(log).find((each) => each.id === id);
    if (!proposal) return {};
    if (accept) checkRevision(log, proposal);
    if (proposal.operation === "plan") {
      const other = calls(log, "propose").some(
        (each) =>
          each.operation === "plan" &&
          each.value === proposal.value &&
          (accept ? each.id !== id : each.id === id) &&
          Object.keys(log.approvalTasks.get(each.id) ?? {}).length > 0,
      );
      if (other)
        throw new Error(
          "Some tasks were already created in a partial approval. Finish that approval or rewind the chat to before it began.",
        );
    }
    const before =
      accept && proposal.operation === "project-rename" ? deps.label(log.project) : undefined;
    const result = accept ? await carryOut(log, proposal) : null;
    const seeder = deps.seeders.get(log.project);
    if (accept && proposal.operation === "plan" && !seeder)
      throw new Error("This prototype cannot change this project. Use a new project.");
    const steps =
      accept && proposal.operation === "plan" && seeder
        ? await approveRows(seeder, log, proposal)
        : null;
    if (accept) checkRevision(log, proposal);
    // A rename moves the chat to the project's new name. An answer is in the chat of its proposal.
    const base = logOf(log.project);
    const now = threadOf(base, proposal.thread ?? null);
    now.put({
      kind: "call",
      by,
      tool: "answer",
      proposal: id,
      accept,
      made: steps?.plan ?? result,
      ...(steps ? { tasks: steps.tasks } : {}),
      ...(before !== undefined ? { before } : {}),
    });
    now.approvalTasks.delete(id);
    touched(now.project);
    // Her go for a contract, a plan, or a shape of the code is followed by the next task of the
    // part's planning, which the session takes up at once.
    if (by === "person" && accept && goesOn(now, proposal)) turns.start(now, "");
    // A go may be what the plan of something else waited for.
    if (accept) advance(base);
    return {};
  };
  const approveRows = async (seeder: Seeder, log: ChatLog, proposal: Proposal) => {
    const checkpoint = async () => {
      await touched(log.project);
      const error = unsaved.get(log.project);
      if (error !== undefined)
        throw new Error(
          `The plan's task links could not be saved. Retry approval to save the existing links: ${error}`,
        );
    };
    const previous = log.approvalTasks.get(proposal.id);
    const tasks = previous ?? {};
    log.approvalTasks.set(proposal.id, tasks);
    if (previous !== undefined) await checkpoint();
    return acceptPlan(seeder, log, proposal.value, tasks, checkpoint, () =>
      checkRevision(log, proposal),
    );
  };
  // Whether a plan has a further task after this proposal's go that nothing holds back.
  const goesOn = (log: ChatLog, proposal: Proposal) => {
    if (!deps.runTurn || !["contract", "plan", "shape"].includes(proposal.operation)) return false;
    return runOf(planningOf(log.events), proposal.value)?.next?.state === "doing";
  };
  // Gives a project the name the person typed, and notes it in the chat. Answers with the name
  // its addresses use afterwards.
  const rename = async (log: ChatLog, label: string) => {
    const before = deps.label(log.project) ?? log.project;
    if (label === "" || label === before) return { project: log.project };
    if (working(log, everyThread(log)))
      throw new Error(
        "The project was not renamed because a session is working. Rename it when the session's turn has finished.",
      );
    const name = await move(log, freeName(slug(label), log.project));
    deps.rename(name, label);
    logOf(name).put({ kind: "call", by: "person", tool: "rename", name: label, before });
    touched(name);
    return { project: name };
  };
  // Undoes one entry of a project's log, and notes the undo with the calls that did it.
  const undo = async (log: ChatLog, id: string) => {
    const target = log.events.find((event) => event.id === id);
    const way = target ? wayBack(log.events, target) : { kind: "none" as const };
    if (way.kind === "refused") throw new Error(way.why);
    if (way.kind === "none" || undos(log.events).of.has(id))
      throw new Error("This entry can no longer be undone. Reload the page.");
    const seeder = deps.seeders.get(log.project);
    if (!seeder) throw new Error("This prototype cannot change this project. Use a new project.");
    const made: string[] = [];
    if (way.kind === "calls") for (const call of way.calls) made.push(log.put(call).id);
    if (way.kind === "record") made.push((await takeBack(seeder, log, way.record)).id);
    if (way.kind === "rename")
      deps.rename(await move(log, freeName(slug(way.label), log.project, true)), way.label);
    const now = logOf(log.project);
    now.put({ kind: "call", by: "person", tool: "undo", of: id, with: made });
    touched(now.project);
    return {};
  };
  const create = async () => {
    const name = freeName(`new-${today()}`);
    const seeder = await deps.create(name);
    deps.rename(name, `New ${name.slice("new-".length)}`);
    await seeder.person("workflow-adopt");
    deps.seeders.set(name, seeder);
    made.add(name);
    logOf(name);
    touched(name);
    await deps.created?.(name);
    return { project: name };
  };
  // Notes in a chat what the person did, beside it, to a record the chat added or in a thread
  // on one, so that the chat's list holds everything a session reading it back has to know.
  const witness = (operation: string, body: Record<string, unknown>, result: unknown) => {
    const log = logs.get(body["project"] as string);
    if (!log) return;
    const records = new Set(calls(log, "add").map((added) => added.record));
    const threads = new Map(calls(log, "ask").map((asked) => [asked.thread, asked.ref]));
    const note = (event: Parameters<ChatLog["put"]>[0]) =>
      log.beside.push({ event: log.put(event).id, operation, body });
    const call = { kind: "call", by: "person" } as const;
    const thread = body["thread"] as string;
    const ref = (body["ref"] as string | undefined) ?? threads.get(thread);
    if (operation === "confirm")
      for (const record of body["ids"] as string[])
        if (records.has(record)) note({ ...call, tool: "confirm", record });
    if (ref === undefined || !records.has(ref)) return;
    const text = body["text"] as string;
    if (operation === "ask")
      note({ ...call, tool: "ask", ref, thread: (result as { ids: string[] }).ids[0] ?? "", text });
    if (operation === "reply") note({ ...call, tool: "reply", ref, thread, text });
    if (operation === "close") note({ ...call, tool: "close", ref, thread });
  };
  // Takes a chat back to before one of the person's entries, and the project to the name and
  // the label it had then.
  const goBack = async (log: ChatLog, to: string) => {
    for (const thread of everyThread(log)) {
      const each = threadOf(log, thread);
      turns.halt(each);
      checks.drop(each.key);
    }
    const mark = log.marks.get(to);
    const written = await rewind(log, to, { ...deps, witness });
    const name = mark ? await move(log, mark.project) : log.project;
    if (mark?.label != null) deps.rename(name, mark.label);
    touched(name);
    return written;
  };
  // What a task came from, where this chat made it: the records it rests on. A plan created for
  // a part rests on the part's records, a plan the session proposed on all the chat holds.
  const origin = (log: ChatLog, task: string) => {
    const pick = ({ record, title }: { record: string; title: string }) => ({ record, title });
    const part = planned(log, task);
    if (part)
      return {
        part: part.name,
        records: recordsOf(log, part).map(pick),
        points: pointsOf(log, part).map((point) => point.text),
      };
    if (!calls(log, "answer").some((answer) => answer.made === task)) return null;
    const replaced = new Set(calls(log, "add").map((added) => added.replaces));
    return {
      part: null,
      points: [],
      records: calls(log, "add")
        .filter((added) => !replaced.has(added.record))
        .map(pick),
    };
  };
  // The author starts the build of a finished plan: its coordinator's first turn begins.
  const startBuild = (log: ChatLog, of: string) => {
    const building = buildingOf(planningOf(log.events), of);
    if (!building)
      throw new Error(
        "This plan is not approved yet, so there is nothing to build. Reload the page.",
      );
    if (!deps.runTurn || !deps.seeders.has(log.project))
      throw new Error(
        "The coordinator does not run here: this prototype was started without a real session. Start it with one to build.",
      );
    const at = threadOf(log, building.thread);
    at.put({ kind: "call", by: "person", tool: "build-begin", of });
    turns.start(at, "");
    return Promise.resolve({});
  };
  const act = (log: ChatLog, operation: string, body: Record<string, unknown>) => {
    // The chat the person or a session acts in: a plan's own where the call names it.
    const at = threadOf(log, typeof body["thread"] === "string" ? body["thread"] : null);
    switch (operation) {
      case "chat-say":
        return hears(
          at,
          { kind: "message", by: "person", text: body["text"] as string },
          body["text"] as string,
        );
      case "chat-respond":
        return respond(log, body["answers"] as Answer[]);
      case "chat-ask-instead": {
        const seeder = deps.seeders.get(log.project);
        if (!seeder)
          throw new Error("This prototype cannot change this project. Use a new project.");
        // A made-up session has nothing to ask with, so only the record is taken back.
        return askInstead(seeder, log, body["record"]).then((asked) => {
          if (deps.runTurn) return hears(log, asked, "");
          log.put(asked);
          return {};
        });
      }
      case "chat-call":
        return session.call(at, body);
      case "chat-checks":
        return checks.held(log).then((held) => ({
          checks: calls(log, "check"),
          running: everyThread(log).flatMap((thread) =>
            checks.running(threadKey(log.project, thread)),
          ),
          waiting: waitingRecords(log.events, held),
          waitingParts: waitingParts(log.events),
        }));
      case "chat-recheck":
        return session.again(log, body["of"], body["about"] as string).then(() => ({}));
      case "chat-rename":
        return rename(log, (body["name"] as string).trim());
      case "chat-stop":
        checks.drop(at.key);
        if (turns.halt(at)) at.put({ kind: "call", by: "person", tool: "stop" });
        return Promise.resolve({});
      case "chat-origin":
        return Promise.resolve(origin(log, body["task"] as string));
      case "chat-rewind":
        return goBack(log, body["to"] as string);
      case "chat-act":
        return answer(log, body["item"] as string, body["accept"] === true);
      case "chat-log":
        return Promise.resolve(historyOf(log.events, deps.seeders.has(log.project)));
      case "chat-undo":
        return undo(log, body["entry"] as string);
      // A plan she starts is worked out in a chat of its own, by a session of its own that starts
      // at once where nothing holds the plan back. The project's chat can go back to before it.
      case "chat-part-plan": {
        const own = threadOf(log, String(body["part"]));
        const seeder = deps.seeders.get(log.project);
        const before = seeder ? markFor(log) : null;
        return (
          before?.then(async (mark) => {
            const made = await roadmapAct(own, seeder, operation, body);
            const noted = log.events.at(-1);
            if (noted) log.marks.set(noted.id, mark);
            advance(log);
            return made;
          }) ?? roadmapAct(own, seeder, operation, body)
        );
      }
      // Resuming a part's planning starts what waited in its chats, and overturning a decision
      // is answered by a turn in the chat of the plan it is in.
      case "chat-run-resume": {
        const part = String(body["part"]);
        threadOf(log, part).put({ kind: "call", by: "person", tool: "run-resume", part });
        for (const thread of log.threads.keys()) tried.delete(threadKey(log.project, thread));
        advance(log);
        return Promise.resolve({});
      }
      case "chat-overturn": {
        const decision = planningOf(log.events).decisions.find(
          (each) => each.id === body["decision"] && !each.overturned,
        );
        if (!decision) throw new Error("This decision is no longer there. Reload the page.");
        const taken = takenInstead(decision, body["take"]);
        const at = threadOf(log, decision.of);
        const overturned = {
          kind: "call",
          by: "person",
          tool: "overturn",
          decision: decision.id,
        } as const;
        if (taken === null) return hears(at, overturned, "");
        at.put(overturned);
        return hears(at, { kind: "message", by: "person", text: taken }, taken);
      }
      // A built part taken up again is planned anew in its plan's chat, whose session starts.
      // A rewind to before it takes the seeded rows back as they were, as for a plan's start.
      case "chat-part-again": {
        const again = () =>
          partAgain(log, body, "person", {
            unbuilt: () => "This part is not built yet. Reload the page to see its current state.",
            off: () =>
              "This part is set aside. Put it back on the list first, then start the new round.",
            text: "Write what the new round is for, and try again.",
          });
        const seeder = deps.seeders.get(log.project);
        const before = seeder ? markFor(log) : null;
        if (!before) {
          again();
          advance(log);
          return Promise.resolve({});
        }
        return before.then((mark) => {
          const made = again();
          log.marks.set(made.id, mark);
          advance(log);
          return {};
        });
      }
      case "chat-build-start":
        return startBuild(log, String(body["of"]));
      case "chat-seen": {
        for (const id of body["items"] as string[]) log.seen.add(id);
        return Promise.resolve({});
      }
      default:
        return (
          questionAct(at, operation, body, hears) ??
          talkAct(at, operation, body, hears)?.then((done) => {
            void talk.after(at);
            return done;
          }) ??
          needKindAct(at, operation, body) ??
          offerAct(log, operation, body, deps.preferences?.add) ??
          termAct(log, operation, body) ??
          roadmapAct(log, deps.seeders.get(log.project), operation, body)
        );
    }
  };

  // The chats whose running turn an operation of the person would cut across: that of the
  // proposal she answers, those of the points she answers, and otherwise every one.
  const concerned = (log: ChatLog, operation: string, body: Record<string, unknown>) => {
    const threadOfEvent = (id: unknown) =>
      log.events.find((event) => event.id === id)?.thread ?? null;
    if (operation === "chat-act") return [threadOfEvent(body["item"])];
    if (
      operation === "chat-question-sort" ||
      operation === "chat-questions-confirm" ||
      operation === "chat-talk-seat" ||
      operation === "chat-talk-answer" ||
      operation === "chat-questions-drop"
    )
      return [typeof body["thread"] === "string" ? body["thread"] : null];
    if (operation === "chat-respond")
      return (body["answers"] as Answer[]).map((answer) => threadOfEvent(answer.point));
    return everyThread(log);
  };

  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Record<string, unknown>): Promise<unknown> | undefined {
      if (operation === "project-new") return create();
      if (!operation.startsWith("chat-")) return undefined;
      const log = logOf(body["project"] as string);
      if (operation === "chat-read")
        return Promise.resolve(
          log.project === body["project"]
            ? view(log)
            : { ...view(log), movedFrom: body["project"] as string },
        );
      if (operation === "chat-parts") return Promise.resolve(partsRead(log.events));
      if (operation === "chat-terms") return Promise.resolve(termsRead(log.events));
      const exclusiveWrite = ["chat-rename", "chat-rewind", "chat-undo"].includes(operation);
      const duringApproval = ["chat-act", "chat-checks", "chat-origin", "chat-log", "chat-seen"];
      if (answering.has(log.project) && !exclusiveWrite && !duringApproval.includes(operation))
        return Promise.reject(
          new Error("A change to this project is in progress. Try again when it has finished."),
        );
      const why = notYet(
        log.events,
        working(log, concerned(log, operation, body)),
        operation,
        body,
      );
      if (why !== null) return Promise.reject(new Error(why));
      const run = (current: ChatLog) =>
        act(current, operation, body)?.finally(() => touched(current.project));
      return exclusiveWrite ? exclusive(log, async (current) => run(current)) : run(log);
    },
    // Why the person cannot do this to a record of a chat yet; null where she can.
    notYet(operation: string, body: Record<string, unknown>): string | null {
      const log = logs.get(body["project"] as string);
      if (!log) return null;
      return notYet(log.events, working(log, concerned(log, operation, body)), operation, body);
    },
    witness,
    touched,
    step: turns.step,
    // Notes in a project's chat what its session looked up while its turn runs.
    lookedUp(project: string, how: LookUp, text: string) {
      if (turns.status(project) === undefined) return;
      logOf(project).put({ kind: "call", by: "session", tool: "look-up", how, text });
      touched(project);
    },
    nameOf,
    // A project's list of events, and one more event of it that something beside the chat made.
    events: (project: string) => logOf(project).events,
    note(project: string, event: Fresh) {
      const log = logOf(project);
      log.put(event);
      touched(log.project);
      const of = deps.runTurn && deps.seeders.has(project) ? wokenBy(log.events) : null;
      if (of !== null) turns.start(threadOf(log, buildThread(of)), "");
    },
    // Whether a session works in the chat of one of these plans.
    busy: (project: string, threads: readonly string[]) => working(logOf(project), threads),
    // Takes back the records a plan's chat added from the event at `from` on, newest first, as
    // its undo would. Answers why each record that stays could not be taken back.
    async undoRecords(project: string, thread: string, from: number) {
      const log = logOf(project);
      const added = log.events
        .slice(from)
        .filter(
          (event) => event.kind === "call" && event.tool === "add" && event.thread === thread,
        );
      const stayed: string[] = [];
      for (const record of added.toReversed()) {
        if (undos(log.events).of.has(record.id)) continue;
        await undo(log, record.id).catch((error: unknown) =>
          stayed.push(error instanceof Error ? error.message : String(error)),
        );
      }
      return stayed;
    },
    // Lets a plan's chat go on after something of it was taken back: its turns from the event at
    // `from` on are forgotten, every one where it is 0, and a turn starts where `start` says so.
    restart(project: string, thread: string, from: number, start: boolean) {
      const base = logOf(project);
      const log = threadOf(base, thread);
      turns.halt(log);
      log.turns.splice(0, log.turns.length, ...log.turns.filter((turn) => turn.upTo <= from));
      tried.delete(log.key);
      touched(base.project);
      if (start) advance(base);
    },
    // What waits for the person's go in the chats: each contract, plan, and shape of the code a
    // session proposed, as an item of the waiting list.
    waiting: () =>
      [...logs.values()].flatMap((log) =>
        unanswered(log)
          .filter((proposal) => ["contract", "plan", "shape"].includes(proposal.operation))
          .map((proposal) => ({
            kind: "proposal",
            project: log.project,
            proposal: proposal.id,
            thread: proposal.thread ?? null,
            question: `The ${proposal.title.charAt(0).toLowerCase()}${proposal.title.slice(1)} waits for you`,
            options: [],
            about: null,
            task: null,
            by: AGENT,
            at: proposal.at,
            answers: [],
          })),
      ),
    // The projects whose chats are kept here.
    projects: () => [...logs.keys()],
    // Brings back the chats kept from earlier runs, each with its project as it stood.
    async resume() {
      for (const kept of await deps.keep.all()) {
        const seeder = await deps.create(kept.project);
        await deps.rows.put(kept.project, kept.rows);
        if (kept.label !== null) deps.rename(kept.project, kept.label);
        deps.seeders.set(kept.project, seeder);
        made.add(kept.project);
        const log = chatLog(kept.project, kept.log);
        logs.set(kept.project, log);
        // A project renamed before a rename moved it still has its dated name.
        if (
          kept.label !== null &&
          kept.project.startsWith("new-") &&
          !kept.label.startsWith("New ")
        )
          deps.rename(await move(log, freeName(slug(kept.label), kept.project)), kept.label);
      }
    },
  };
}
