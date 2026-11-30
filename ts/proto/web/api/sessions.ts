import { call } from "./client.ts";

export interface Message {
  readonly by: "session" | "person";
  readonly text: string;
  readonly at: string;
  // The answers a question offers; the person may also write her own.
  readonly options?: readonly string[];
}
// A session lodge launched, as the prototype's server makes them up.
export interface Session {
  readonly id: string;
  readonly project: string;
  // Null for a project chat, which belongs to the project and no task.
  readonly task: { readonly id: string; readonly title: string; readonly step: string } | null;
  readonly agent: string;
  readonly machine: string;
  readonly started: string;
  readonly ended: { readonly at: string; readonly why: string } | null;
  // asks: waits for the person's answer; working: a turn runs; idle: waits for her next message.
  readonly state: "asks" | "working" | "idle";
  readonly status: string;
  readonly steps: readonly { readonly text: string; readonly state: string }[];
  readonly messages: readonly Message[];
}
export interface Opening {
  readonly project: string;
  readonly task: Session["task"];
  readonly agent: string;
  // The person's first message; empty for a session that starts from its brief alone.
  readonly text: string;
}

// The sessions on a task, or with null the project's chats; the newest first.
export const sessionsOf = (project: string, task: string | null) =>
  call<readonly Session[]>("sessions-of", { project, task });
export const readSession = (project: string, session: string) =>
  call<Session>("session-read", { project, session });
export const sayTo = (project: string, session: string, text: string) =>
  call("session-say", { project, session, text });
export const stopSession = (project: string, session: string) =>
  call("session-stop", { project, session });
export const openSession = async (opening: Opening) =>
  (await call<{ readonly session: string }>("session-open", opening)).session;
