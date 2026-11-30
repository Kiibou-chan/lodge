import { call } from "./client.ts";

interface Placed {
  readonly id: string;
  readonly at: string;
  readonly by: "person" | "session";
}
// The operation a proposal would run on the person's yes.
export type Proposable = "project-rename" | "task-new";
// The person's answer to one open point.
export interface Answer {
  readonly point: string;
  readonly text: string;
}
// A call to lodge that the person or the session made in a chat.
type Call =
  | { readonly tool: "heading"; readonly title: string }
  // One thing the chat has not settled; the event's ID names the point.
  | {
      readonly tool: "open-point";
      readonly text: string;
      readonly choices?: readonly string[];
      readonly recommended?: string;
      // Whether more than one choice may be taken.
      readonly several?: boolean;
    }
  | { readonly tool: "settle-point"; readonly point: string; readonly reason: string }
  | { readonly tool: "respond"; readonly answers: readonly Answer[] }
  | {
      readonly tool: "add";
      readonly record: string;
      // The specification entry the decision creates or edits.
      readonly entry: string;
      // The earlier record of this chat that this one replaces.
      readonly replaces?: string;
      // The open points this record settles.
      readonly settles?: readonly string[];
      readonly title: string;
      readonly area: string;
      // said: the person's own words, restated; inferred: what the session concluded or chose.
      readonly basis: "said" | "inferred";
    }
  | {
      readonly tool: "propose";
      readonly operation: Proposable;
      readonly title: string;
      readonly text: string;
      readonly value: string;
    }
  | {
      readonly tool: "answer";
      readonly proposal: string;
      readonly accept: boolean;
      // The ID of what the operation made, for a plan its task.
      readonly made: string | null;
    }
  | { readonly tool: "stop" }
  | { readonly tool: "confirm"; readonly record: string }
  | { readonly tool: "ask"; readonly ref: string; readonly thread: string; readonly text: string }
  | { readonly tool: "reply"; readonly ref: string; readonly thread: string; readonly text: string }
  | { readonly tool: "close"; readonly ref: string; readonly thread: string };
export type ChatEvent = Placed &
  ({ readonly kind: "message"; readonly text: string } | ({ readonly kind: "call" } & Call));

// A project's chat as a session would read it back: its messages and calls in order. The
// prototype's server makes the session's side up.
export interface Chat {
  readonly project: string;
  readonly agent: string;
  readonly state: "asks" | "working" | "idle";
  readonly status: string;
  readonly events: readonly ChatEvent[];
  // The events the person had on her screen.
  readonly seen: readonly string[];
  // The person's messages and sets of answers that the chat can go back to.
  readonly rewindable: readonly string[];
  // The name the chat was asked for, where the project has been renamed since.
  readonly movedFrom?: string;
}

export const readChat = (project: string) => call<Chat>("chat-read", { project });
export const sayInChat = (project: string, text: string) => call("chat-say", { project, text });
export const respondInChat = (project: string, answers: readonly Answer[]) =>
  call("chat-respond", { project, answers });
// Takes the chat back to just before one of the person's messages or sets of answers, and
// answers with what she had written there.
export const rewindChat = (project: string, to: string) =>
  call<{ readonly text: string; readonly answers: readonly Answer[] }>("chat-rewind", {
    project,
    to,
  });
export const stopTurn = (project: string) => call("chat-stop", { project });
export const answerProposal = (project: string, item: string, accept: boolean) =>
  call("chat-act", { project, item, accept });
export const markSeen = (project: string, items: readonly string[]) =>
  call("chat-seen", { project, items });
// The records of the project chat that made a task by an accepted proposal, or null for a task
// that did not come from the chat.
export const chatOrigin = (project: string, task: string) =>
  call<{ readonly records: readonly { readonly record: string; readonly title: string }[] } | null>(
    "chat-origin",
    { project, task },
  );
// A blank project under a dated default name; answers with that name.
export const newProject = async () =>
  (await call<{ readonly project: string }>("project-new")).project;
