// The project chats of the prototype: each a list of messages and calls. The session's side is
// made up unless a real one is started; what its calls write and what its proposals make are
// real records and tasks.
import type { ProjectRows } from "../rows.ts";
import type { Seeder } from "../seed/agent.ts";
import type { ChatKeep } from "./keep.ts";
import { type ChatLog, chatLog } from "./log.ts";
import { rewind } from "./rewind.ts";
import { sessionCall } from "./session.ts";
import { sessionTools } from "./tools.ts";
import { chatTurns, type RunTurn } from "./turns.ts";
import type { Answer, Chat, ChatEvent } from "./types.ts";

const AGENT = "claude-code";
// How long the desk waits after a change before it writes a chat to its file.
const SAVE_MS = 800;
// The local date, as a new project's default name carries it.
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
}
type Proposal = Extract<ChatEvent, { tool: "propose" }>;
const calls = <T extends string>(log: ChatLog, tool: T) =>
  log.events.filter(
    (event): event is Extract<ChatEvent, { tool: T }> =>
      event.kind === "call" && event.tool === tool,
  );
const unanswered = (log: ChatLog) => {
  const answered = new Set(calls(log, "answer").map((answer) => answer.proposal));
  return calls(log, "propose").filter((proposal) => !answered.has(proposal.id));
};

export function chatDesk(deps: Deps, initial: readonly ChatLog[]) {
  const logs = new Map(initial.map((log) => [log.project, log]));
  const turns = chatTurns(deps);
  // The projects made here, whose chats are kept between runs.
  const made = new Set<string>();
  const saves = new Map<string, ReturnType<typeof setTimeout>>();
  const logOf = (project: string) => {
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
  const says = (log: ChatLog, text: string) => log.put({ kind: "message", by: "session", text });

  // Puts what the person wrote, with the project's rows as they were before it, and starts the
  // turn that answers it.
  const hears = async (log: ChatLog, event: Parameters<ChatLog["put"]>[0], text: string) => {
    const rows = deps.seeders.has(log.project) ? await deps.rows.take(log.project) : null;
    const put = log.put(event);
    if (rows) log.marks.set(put.id, rows);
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
  // Runs the operation a proposal names; answers with the ID of what it made.
  const carryOut = async (log: ChatLog, proposal: Proposal): Promise<string | null> => {
    if (proposal.operation === "project-rename") {
      deps.rename(log.project, proposal.value);
      return null;
    }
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
    const result = accept ? await carryOut(log, proposal) : null;
    log.put({ kind: "call", by: "person", tool: "answer", proposal: id, accept, made: result });
    if (!accept) return {};
    says(
      log,
      result
        ? `Created the plan ${result}. It stands at its first step and waits there.`
        : `Renamed to ${proposal.value}.\nIn this prototype, the project's address keeps its old name.`,
    );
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
  // A call by a real session. A refusal is its answer, not a failure of the request, so that the
  // session can read it.
  const sessionCalls = async (log: ChatLog, body: Record<string, unknown>) => {
    const seeder = deps.seeders.get(log.project);
    const refusal = seeder ? turns.refusal(log.project) : "this project is read only here";
    if (!seeder || refusal !== null) return { error: refusal };
    try {
      const result = await sessionCall(sessionTools(seeder, log), log, body);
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
      case "chat-rewind":
        turns.halt(log);
        return rewind(log, body["to"] as string, { ...deps, witness });
      case "chat-act":
        return answer(log, body["item"] as string, body["accept"] === true);
      case "chat-seen": {
        for (const id of body["items"] as string[]) log.seen.add(id);
        return Promise.resolve({});
      }
      default:
        return undefined;
    }
  };

  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Record<string, unknown>): Promise<unknown> | undefined {
      if (operation === "project-new") return create();
      if (!operation.startsWith("chat-")) return undefined;
      const log = logOf(body["project"] as string);
      if (operation === "chat-read") return Promise.resolve(view(log));
      return act(log, operation, body)?.finally(() => touched(log.project));
    },
    witness,
    touched,
    // Brings back the chats kept from earlier runs, each with its project as it stood.
    async resume() {
      for (const kept of await deps.keep.all()) {
        const seeder = await deps.create(kept.project);
        await deps.rows.put(kept.project, kept.rows);
        if (kept.label !== null) deps.rename(kept.project, kept.label);
        deps.seeders.set(kept.project, seeder);
        made.add(kept.project);
        logs.set(kept.project, chatLog(kept.project, kept.log));
      }
    },
  };
}
