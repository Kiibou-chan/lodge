// The project chats of the prototype: each a list of messages and calls. The session's side is
// made up unless a real one is started; what its calls write and what its proposals make are
// real records and tasks.
import type { ProjectRows } from "../rows.ts";
import type { Seeder } from "../seed/agent.ts";
import { historyOf } from "./history.ts";
import type { Judge } from "./judge.ts";
import type { ChatKeep } from "./keep.ts";
import { type ChatLog, chatLog } from "./log.ts";
import { reviewRoadmap, sentBack } from "./review.ts";
import { rewind } from "./rewind.ts";
import { planned, recordsOf, roadmapAct } from "./roadmap.ts";
import { sessionCall } from "./session.ts";
import { sessionTools } from "./tools.ts";
import { chatTurns, type RunTurn } from "./turns.ts";
import type { Answer, Chat, ChatEvent } from "./types.ts";
import { takeBack, undos, wayBack } from "./undo.ts";

const AGENT = "claude-code";
// What a session is told once when it replies in a turn that made calls.
const SECOND_LOOK =
  "Not taken yet. The page shows every record, part, point, and proposal of this turn as a line, with its text. Strike from your reply every sentence that says what those lines say, including why the parts are in their order where the proposal says it. Then send say again: with what is left, or with an empty text where nothing is left.";
// How long the desk waits after a change before it writes a chat to its file.
const SAVE_MS = 800;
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
  // Checks a roadmap before a real session's proposal of it reaches the person.
  readonly judge?: Judge | undefined;
}
type Proposal = Extract<ChatEvent, { tool: "propose" }>;
const calls = <T extends string>(log: ChatLog, tool: T) =>
  log.events.filter(
    (event): event is Extract<ChatEvent, { tool: T }> =>
      event.kind === "call" && event.tool === tool,
  );
const unanswered = (log: ChatLog) => {
  const answered = new Set<string>();
  for (const event of log.events) {
    if (event.kind !== "call") continue;
    if (event.tool === "answer") answered.add(event.proposal);
    if (event.tool === "reopen") answered.delete(event.proposal);
  }
  return calls(log, "propose").filter((proposal) => !answered.has(proposal.id));
};

export function chatDesk(deps: Deps, initial: readonly ChatLog[]) {
  const logs = new Map(initial.map((log) => [log.project, log]));
  const turns = chatTurns(deps);
  // The projects made here, whose chats are kept between runs.
  const made = new Set<string>();
  const saves = new Map<string, ReturnType<typeof setTimeout>>();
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
  // Writes a kept chat to its file once what changes it has gone quiet.
  const touched = (project: string) => {
    if (!made.has(project)) return;
    clearTimeout(saves.get(project));
    saves.set(
      project,
      setTimeout(() => void save(project), SAVE_MS),
    );
  };
  const view = (log: ChatLog): Chat => {
    const status = turns.status(log.project);
    const waits = unanswered(log).length;
    return {
      project: log.project,
      agent: AGENT,
      events: log.events,
      seen: [...log.seen],
      // The person's events the chat can go back to.
      rewindable: [...log.marks.keys()],
      ...(status !== undefined
        ? { state: "working", status }
        : waits > 0
          ? {
              state: "asks",
              status: `${waits} ${waits === 1 ? "proposal" : "proposals"} waiting for your answer`,
            }
          : { state: "idle", status: "Ready" }),
    };
  };

  // Puts what the person wrote, with the project's rows as they were before it, and starts the
  // turn that answers it.
  const hears = async (log: ChatLog, event: Parameters<ChatLog["put"]>[0], text: string) => {
    const rows = deps.seeders.has(log.project) ? await deps.rows.take(log.project) : null;
    const put = log.put(event);
    if (rows)
      log.marks.set(put.id, { rows, project: log.project, label: deps.label(log.project) ?? null });
    turns.start(log, text);
    return {};
  };
  const respond = (log: ChatLog, answers: readonly Answer[]) => {
    const points = new Map(calls(log, "open-point").map((point) => [point.id, point.text]));
    const given = answers.filter((answer) => points.has(answer.point) && answer.text.trim() !== "");
    if (given.length === 0) return Promise.resolve({});
    return hears(
      log,
      { kind: "call", by: "person", tool: "respond", answers: given },
      given[0]?.text ?? "",
    );
  };
  // The name a label makes for a project, which no other project has; empty where it makes none.
  // A project that already has the label's name keeps it.
  const freeName = (label: string, own: string) => {
    const base = slug(label);
    let name = base;
    for (let n = 2; name !== own && deps.seeders.has(name); n += 1) name = `${base}-${n}`;
    return name;
  };
  // Gives a project another name, with everything it holds. The server has no rename, since a
  // project's name is its key: the project is made anew under the new name and its rows are
  // moved over. Answers with the name it has afterwards.
  const move = async (log: ChatLog, name: string) => {
    const old = log.project;
    if (!deps.seeders.has(old) || name === "" || name === old || deps.seeders.has(name)) return old;
    const rows = await deps.rows.take(old);
    deps.seeders.set(name, await deps.create(name));
    // The old rows go first: an event's number may be held by one row only.
    await deps.rows.put(old, {});
    await deps.rows.put(name, rows);
    deps.seeders.delete(old);
    logs.set(name, chatLog(name, log.kept()));
    logs.delete(old);
    for (const [earlier, now] of moved) if (now === old) moved.set(earlier, name);
    moved.delete(name);
    moved.set(old, name);
    if (made.delete(old)) {
      made.add(name);
      clearTimeout(saves.get(old));
      await deps.keep.drop(old);
      touched(name);
    }
    return name;
  };
  // Runs the operation a proposal names; answers with the ID of what it made.
  const carryOut = async (log: ChatLog, proposal: Proposal): Promise<string | null> => {
    if (proposal.operation === "project-rename") {
      const name = await move(log, freeName(proposal.value, log.project)).catch(() => log.project);
      deps.rename(name, proposal.value);
      return null;
    }
    // The parts are in the chat's list already; her yes is what puts them on the roadmap.
    if (proposal.operation === "roadmap") return null;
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
  const answer = async (log: ChatLog, id: string, accept: boolean) => {
    const proposal = unanswered(log).find((each) => each.id === id);
    if (!proposal) return {};
    const before =
      accept && proposal.operation === "project-rename" ? deps.label(log.project) : undefined;
    const result = accept ? await carryOut(log, proposal) : null;
    // A rename moves the chat to the project's new name.
    const now = logOf(log.project);
    now.put({
      kind: "call",
      by: "person",
      tool: "answer",
      proposal: id,
      accept,
      made: result,
      ...(before !== undefined ? { before } : {}),
    });
    touched(now.project);
    return {};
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
      deps.rename(await move(log, freeName(way.label, log.project)), way.label);
    const now = logOf(log.project);
    now.put({ kind: "call", by: "person", tool: "undo", of: id, with: made });
    touched(now.project);
    return {};
  };
  const create = async () => {
    const base = `new-${today()}`;
    let name = base;
    for (let n = 2; deps.seeders.has(name); n += 1) name = `${base}-${n}`;
    const seeder = await deps.create(name);
    deps.rename(name, `New ${name.slice("new-".length)}`);
    await seeder.person("workflow-adopt");
    deps.seeders.set(name, seeder);
    made.add(name);
    logOf(name);
    touched(name);
    return { project: name };
  };
  // What the check finds in the roadmap a call proposes; nothing for any other call.
  const checked = async (log: ChatLog, seeder: Seeder, body: Record<string, unknown>) => {
    if (!deps.judge || body["tool"] !== "propose" || body["operation"] !== "roadmap") return [];
    turns.note(log.project, "Checking the roadmap");
    const label = deps.label(log.project) ?? log.project;
    return reviewRoadmap(deps.judge, seeder, log, label).finally(() =>
      turns.note(log.project, "Working"),
    );
  };
  // A call by a real session. A refusal is its answer, not a failure of the request, so that the
  // session can read it.
  const sessionCalls = async (log: ChatLog, body: Record<string, unknown>) => {
    const seeder = deps.seeders.get(log.project);
    const refusal = seeder ? turns.refusal(log.project) : "this project is read only here";
    if (!seeder || refusal !== null) return { error: refusal };
    const reply = body["tool"] === "say" && String(body["text"] ?? "").trim() !== "";
    if (reply && turns.sendsBack(log)) return { error: SECOND_LOOK };
    try {
      const findings = await checked(log, seeder, body);
      // The check takes a while, and the turn may have been stopped or rewound in it.
      if (turns.refusal(log.project) !== null) return { error: turns.refusal(log.project) };
      if (findings.length > 0 && turns.first(log.project, "roadmap"))
        return { error: sentBack(log, findings) };
      const result = await sessionCall(sessionTools(seeder, log), log, body, findings);
      if (body["tool"] === "say") turns.replied(log.project);
      return result;
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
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
    turns.halt(log);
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
    if (part) return { part: part.name, records: recordsOf(log, part).map(pick) };
    if (!calls(log, "answer").some((answer) => answer.made === task)) return null;
    const replaced = new Set(calls(log, "add").map((added) => added.replaces));
    return {
      part: null,
      records: calls(log, "add")
        .filter((added) => !replaced.has(added.record))
        .map(pick),
    };
  };
  const act = (log: ChatLog, operation: string, body: Record<string, unknown>) => {
    switch (operation) {
      case "chat-say":
        return hears(
          log,
          { kind: "message", by: "person", text: body["text"] as string },
          body["text"] as string,
        );
      case "chat-respond":
        return respond(log, body["answers"] as Answer[]);
      case "chat-call":
        return sessionCalls(log, body);
      case "chat-stop":
        if (turns.halt(log)) log.put({ kind: "call", by: "person", tool: "stop" });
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
      case "chat-seen": {
        for (const id of body["items"] as string[]) log.seen.add(id);
        return Promise.resolve({});
      }
      default:
        return roadmapAct(log, deps.seeders.get(log.project), operation, body);
    }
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
      return act(log, operation, body)?.finally(() => touched(log.project));
    },
    witness,
    touched,
    nameOf,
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
          deps.rename(await move(log, freeName(kept.label, kept.project)), kept.label);
      }
    },
  };
}
