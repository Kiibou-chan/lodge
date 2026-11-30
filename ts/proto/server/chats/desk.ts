// The project chats of the prototype: each a list of messages and calls in memory. The session's
// side is made up; what its calls write and what its proposals make are real records and tasks.
import type { Seeder } from "../seed/agent.ts";
import { type ChatLog, chatLog } from "./log.ts";
import { sessionCall } from "./session.ts";
import { sessionTools } from "./tools.ts";
import type { Chat, ChatEvent } from "./types.ts";

// How long a made-up session takes to answer.
const ANSWER_MS = 4000;
const AGENT = "claude-code";
const TITLE_LENGTH = 70;
const FROM_CHAT = [
  "chat",
  "From the chat",
  "What the project chat wrote down in your words.",
] as const;
// The local date, as a new project's default name carries it.
const today = () => new Date().toLocaleDateString("sv");
const firstSentence = (text: string) =>
  (text.split(/(?<=[.!?])\s+/u)[0] ?? text).replaceAll("\n", " ").trim();

interface Deps {
  // The calls of a project the desk may write to; an imported project has none.
  readonly seeders: Map<string, Seeder>;
  readonly create: (name: string) => Promise<Seeder>;
  readonly rename: (project: string, label: string) => void;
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
  // The status line of the turn that runs in a project's chat.
  const working = new Map<string, string>();
  const turns = new Map<string, ReturnType<typeof setTimeout>>();
  // The projects whose chat a real session answers, and how far each was handed its chat.
  const driven = new Map<string, number>();
  const logOf = (project: string) => {
    const kept = logs.get(project) ?? chatLog(project);
    logs.set(project, kept);
    return kept;
  };
  const view = (log: ChatLog): Chat => {
    const status = working.get(log.project);
    const waits = unanswered(log).length;
    return {
      project: log.project,
      agent: AGENT,
      events: log.events,
      seen: [...log.seen],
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

  const stop = (log: ChatLog) => {
    const turn = turns.get(log.project);
    if (turn === undefined) return {};
    clearTimeout(turn);
    turns.delete(log.project);
    working.delete(log.project);
    log.put({ kind: "call", by: "person", tool: "stop" });
    return {};
  };
  // The session's made-up turn: it works for a moment, answers, and adds her first sentence as a
  // record in her words, to show how one forms.
  const takeTurn = (log: ChatLog, text: string) => {
    clearTimeout(turns.get(log.project));
    working.set(log.project, "Reading your message");
    const turn = setTimeout(async () => {
      turns.delete(log.project);
      const seeder = deps.seeders.get(log.project);
      const said = firstSentence(text);
      let failed: string | null = seeder ? null : "this project is read only here";
      if (seeder)
        await sessionTools(seeder, log)
          .add({
            area: FROM_CHAT,
            title: said.replace(/[.!?]+$/u, "").slice(0, TITLE_LENGTH),
            text: said,
            why: "Said in the project chat.",
            quote: said,
          })
          .catch((error: unknown) => {
            failed = error instanceof Error ? error.message : String(error);
          });
      says(
        log,
        failed === null
          ? "This is the prototype: a real session would answer here.\nTo show how a record forms, it added your first sentence as you said it."
          : `This is the prototype: a real session would answer here.\nIt could not add a record: ${failed}`,
      );
      working.delete(log.project);
    }, ANSWER_MS);
    turns.set(log.project, turn);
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
    const made = await seeder.agent("task-new", {
      title: proposal.value,
      text: proposal.text,
      kind: "plan",
      assignee: seeder.w.person,
    });
    return made["id"] as string;
  };
  const answer = async (log: ChatLog, id: string, accept: boolean) => {
    const proposal = unanswered(log).find((each) => each.id === id);
    if (!proposal) return {};
    const made = accept ? await carryOut(log, proposal) : null;
    log.put({ kind: "call", by: "person", tool: "answer", proposal: id, accept, made });
    if (!accept) return {};
    says(
      log,
      made
        ? `Created the plan ${made}. It stands at its first step and waits there.`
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
    logOf(name);
    return { project: name };
  };

  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Record<string, unknown>): Promise<unknown> | undefined {
      if (operation === "project-new") return create();
      if (!operation.startsWith("chat-")) return undefined;
      const log = logOf(body["project"] as string);
      switch (operation) {
        case "chat-read":
          return Promise.resolve(view(log));
        case "chat-say": {
          log.put({ kind: "message", by: "person", text: body["text"] as string });
          if (driven.has(log.project)) working.set(log.project, "Waiting for the session");
          else takeTurn(log, body["text"] as string);
          return Promise.resolve({});
        }
        case "chat-drive":
          driven.set(log.project, log.events.length);
          return Promise.resolve({});
        // What a real session's turn starts with: everything the person said and did since the
        // session was last handed the chat.
        case "chat-turn": {
          const from = driven.get(log.project) ?? 0;
          driven.set(log.project, log.events.length);
          return Promise.resolve(log.events.slice(from).filter((event) => event.by === "person"));
        }
        // A call by a real session; its reply ends its turn. A refusal is its answer, not a
        // failure of the request, so that the session can read it.
        case "chat-call": {
          const seeder = deps.seeders.get(log.project);
          if (!seeder) return Promise.resolve({ error: "this project is read only here" });
          if (body["tool"] === "say") working.delete(log.project);
          return sessionCall(sessionTools(seeder, log), log, body).catch((error: unknown) => ({
            error: error instanceof Error ? error.message : String(error),
          }));
        }
        case "chat-stop":
          return Promise.resolve(stop(log));
        case "chat-act":
          return answer(log, body["item"] as string, body["accept"] === true);
        case "chat-seen": {
          for (const id of body["items"] as string[]) log.seen.add(id);
          return Promise.resolve({});
        }
        default:
          return undefined;
      }
    },
    // Notes in a chat what the person did, beside it, to a record the chat added or in a thread
    // on one, so that the chat's list holds everything a session reading it back has to know.
    witness(operation: string, body: Record<string, unknown>, result: unknown) {
      const log = logs.get(body["project"] as string);
      if (!log) return;
      const records = new Set(calls(log, "add").map((added) => added.record));
      const threads = new Map(calls(log, "ask").map((asked) => [asked.thread, asked.ref]));
      const call = { kind: "call", by: "person" } as const;
      const thread = body["thread"] as string;
      const ref = (body["ref"] as string | undefined) ?? threads.get(thread);
      if (operation === "confirm")
        for (const record of body["ids"] as string[])
          if (records.has(record)) log.put({ ...call, tool: "confirm", record });
      if (ref === undefined || !records.has(ref)) return;
      const text = body["text"] as string;
      if (operation === "ask")
        log.put({
          ...call,
          tool: "ask",
          ref,
          thread: ((result as { ids: string[] }).ids[0] ?? "") as string,
          text,
        });
      if (operation === "reply") log.put({ ...call, tool: "reply", ref, thread, text });
      if (operation === "close") log.put({ ...call, tool: "close", ref, thread });
    },
  };
}
