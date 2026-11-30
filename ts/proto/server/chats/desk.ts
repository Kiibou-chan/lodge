// The project chats of the prototype: made-up conversations in memory that answer their own
// operations. What a chat writes down and what its proposals make are real records and tasks.
import type { Seeder } from "../seed/agent.ts";
import { writeDown } from "./notes.ts";
import type { Chat, ChatItem, Proposed } from "./types.ts";

// An item before the desk gives it an ID and a time.
type Fresh = ChatItem extends infer Each
  ? Each extends ChatItem
    ? Omit<Each, "id" | "at">
    : never
  : never;

// How long a made-up session takes to answer.
const ANSWER_MS = 4000;
const now = () => new Date().toISOString();
// The local date, as a new project's default name carries it.
const today = () => new Date().toLocaleDateString("sv");

interface Deps {
  // The calls of a project the desk may write to; an imported project has none.
  readonly seeders: Map<string, Seeder>;
  readonly create: (name: string) => Promise<Seeder>;
  readonly rename: (project: string, label: string) => void;
}
const blank = (project: string): Chat => ({
  project,
  agent: "claude-code",
  state: "idle",
  status: "Ready",
  items: [],
  open: [],
});
const asking = (chat: Chat) =>
  chat.items.filter((item) => item.kind === "action" && item.state === "asks").length;
const settled = (chat: Chat): Chat => {
  const waits = asking(chat);
  return waits > 0
    ? {
        ...chat,
        state: "asks",
        status: `${waits} ${waits === 1 ? "proposal" : "proposals"} waiting for your answer`,
      }
    : { ...chat, state: "idle", status: "Ready" };
};

export function chatDesk(deps: Deps, initial: readonly Chat[]) {
  const chats = new Map(initial.map((chat) => [chat.project, chat]));
  let minted = 0;
  const chatOf = (project: string) => chats.get(project) ?? blank(project);
  const change = (project: string, to: (chat: Chat) => Chat) =>
    chats.set(project, to(chatOf(project)));
  const put = (project: string, ...items: readonly Fresh[]) =>
    change(project, (chat) => ({
      ...chat,
      items: [
        ...chat.items,
        ...items.map((item) => {
          minted += 1;
          return { ...item, id: `c-new${minted}`, at: now() } as ChatItem;
        }),
      ],
    }));
  const says = (project: string, text: string) =>
    put(project, { kind: "message", by: "session", text });

  // The session's made-up turn: it works for a moment, answers, and writes her first sentence
  // down as a record, to show how one forms.
  const turns = new Map<string, ReturnType<typeof setTimeout>>();
  const stop = (project: string) => {
    const turn = turns.get(project);
    if (turn === undefined) return {};
    clearTimeout(turn);
    turns.delete(project);
    put(project, { kind: "notice", text: "You stopped the reply." });
    change(project, settled);
    return {};
  };
  const takeTurn = (project: string, text: string) => {
    clearTimeout(turns.get(project));
    change(project, (chat) => ({ ...chat, state: "working", status: "Reading your message" }));
    const turn = setTimeout(async () => {
      turns.delete(project);
      const seeder = deps.seeders.get(project);
      const note = seeder ? await writeDown(seeder, text) : null;
      says(
        project,
        note?.kind === "written"
          ? "This is the prototype: a real session would answer here.\nTo show how a record forms, it wrote down your first sentence as you said it."
          : `This is the prototype: a real session would answer here.${note ? `\nIt could not write a record: ${note.why}` : ""}`,
      );
      if (note?.kind === "written")
        put(project, {
          kind: "record",
          record: note.record,
          area: note.area,
          basis: "said",
          seen: false,
        });
      change(project, settled);
    }, ANSWER_MS);
    turns.set(project, turn);
  };

  const carryOut = async (project: string, action: Proposed): Promise<string | null> => {
    if (action.act === "rename") {
      deps.rename(project, action.value);
      says(
        project,
        `Renamed to ${action.value}.\nIn this prototype, the project's address keeps its old name.`,
      );
      return null;
    }
    const seeder = deps.seeders.get(project);
    if (!seeder)
      throw new Error(
        "This prototype cannot create a plan in this project. Create it in a new project instead.",
      );
    const made = await seeder.agent("task-new", {
      title: action.value,
      text: action.text,
      kind: "plan",
      assignee: seeder.w.person,
    });
    const id = made["id"] as string;
    says(project, `Created the plan ${id}. It stands at its first step and waits there.`);
    return id;
  };
  const answerAction = async (project: string, id: string, accept: boolean) => {
    const action = chatOf(project).items.find((item) => item.id === id);
    if (action?.kind !== "action" || action.state !== "asks") return {};
    const made = accept ? await carryOut(project, action) : null;
    change(project, (chat) =>
      settled({
        ...chat,
        items: chat.items.map((item) =>
          item.id === id ? { ...action, state: accept ? "done" : "declined", made } : item,
        ),
      }),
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
    chats.set(name, blank(name));
    return { project: name };
  };

  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Record<string, unknown>): Promise<unknown> | undefined {
      const project = body["project"] as string;
      switch (operation) {
        case "project-new":
          return create();
        case "chat-read":
          return Promise.resolve(chatOf(project));
        case "chat-say": {
          put(project, { kind: "message", by: "person", text: body["text"] as string });
          takeTurn(project, body["text"] as string);
          return Promise.resolve({});
        }
        case "chat-stop":
          return Promise.resolve(stop(project));
        case "chat-act":
          return answerAction(project, body["item"] as string, body["accept"] === true);
        case "chat-seen": {
          const seen = new Set(body["items"] as string[]);
          change(project, (chat) => ({
            ...chat,
            items: chat.items.map((item) =>
              item.kind === "record" && seen.has(item.id) ? { ...item, seen: true } : item,
            ),
          }));
          return Promise.resolve({});
        }
        default:
          return undefined;
      }
    },
  };
}
