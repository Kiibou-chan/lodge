// The Sessions place of the prototype: made-up sessions in memory that answer their own
// operations, since the server launches none without a runner.
import type { SampleSessions } from "../seed/index.ts";
import { initialSessions } from "./seed.ts";
import type { DeskSession, Message } from "./types.ts";

// How long a made-up session takes to answer.
const ANSWER_MS = 4000;
const now = () => new Date().toISOString();
const words = (text: string) => text.trim().split(/\s+/u).length;

// What a made-up session answers; it says that it is made up.
const answerTo = (text: string): string => {
  const n = words(text);
  return `This is the prototype: a real session would answer here.\nYour message had ${n} ${n === 1 ? "word" : "words"}.`;
};
const FROM_BRIEF =
  "This is the prototype: a real session would read its brief and start on the task here.";

interface Opening {
  readonly project: string;
  readonly task: DeskSession["task"];
  readonly agent: string;
  readonly text: string;
}

export function sessionDesk(ids: SampleSessions) {
  let sessions = initialSessions(ids);
  let minted = 0;
  const change = (id: string, to: (session: DeskSession) => DeskSession) => {
    sessions = sessions.map((session) => (session.id === id ? to(session) : session));
  };
  const say = (id: string, message: Message) =>
    change(id, (session) => ({ ...session, messages: [...session.messages, message] }));
  // The session's made-up turn: it works for a moment, answers, and waits again.
  const takeTurn = (id: string, answer: string) => {
    change(id, (session) => ({ ...session, state: "working", status: "Reading your message" }));
    setTimeout(() => {
      if (sessions.find((session) => session.id === id)?.ended) return;
      say(id, { by: "session", text: answer, at: now() });
      change(id, (session) => ({ ...session, state: "idle", status: "Ready" }));
    }, ANSWER_MS);
  };
  const open = ({ project, task, agent, text }: Opening): DeskSession => {
    minted += 1;
    const session: DeskSession = {
      id: `r-new${String(minted).padStart(3, "0")}`,
      project,
      task,
      agent,
      machine: "workbench",
      started: now(),
      ended: null,
      state: "idle",
      status: "Starting",
      steps: [],
      messages: text === "" ? [] : [{ by: "person", text, at: now() }],
    };
    sessions = [...sessions, session];
    takeTurn(session.id, text === "" ? FROM_BRIEF : answerTo(text));
    return session;
  };
  return {
    // Forgets the sessions on tasks a project no longer has, as after a rewind of its chat.
    forget(projects: readonly string[], has: (task: string) => boolean) {
      sessions = sessions.filter(
        (session) =>
          !projects.includes(session.project) || session.task === null || has(session.task.id),
      );
    },
    // The desk's answer to an operation on its sessions, or undefined when it has none.
    answer(operation: string, body: Record<string, unknown>): unknown {
      if (operation === "sessions-of")
        return sessions
          .filter(
            (session) =>
              session.project === body["project"] &&
              (session.task?.id ?? null) === (body["task"] ?? null),
          )
          .reverse();
      if (operation === "session-open") return { session: open(body as unknown as Opening).id };
      const hit = sessions.find((session) => session.id === body["session"]);
      if (!hit) return undefined;
      switch (operation) {
        case "session-read":
          return hit;
        case "session-say": {
          const text = body["text"] as string;
          say(hit.id, { by: "person", text, at: now() });
          takeTurn(hit.id, answerTo(text));
          return {};
        }
        case "session-stop":
          change(hit.id, (session) => ({
            ...session,
            state: "idle",
            status: "Ended",
            ended: { at: now(), why: "You stopped it." },
          }));
          return {};
        default:
          return undefined;
      }
    },
  };
}
