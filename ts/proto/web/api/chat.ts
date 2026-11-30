import { call } from "./client.ts";

interface Placed {
  readonly id: string;
  readonly at: string;
}
// A heading the session gives a stretch of the talk.
type Topic = Placed & { readonly kind: "topic"; readonly title: string };
type Said = Placed & {
  readonly kind: "message";
  readonly by: "session" | "person";
  readonly text: string;
};
// A quiet line on what happened to the session, such as a stopped turn.
type Noticed = Placed & { readonly kind: "notice"; readonly text: string };
// A record the session wrote down where it came up.
export type Recorded = Placed & {
  readonly kind: "record";
  readonly record: string;
  // The title of the area its entry stands in.
  readonly area: string;
  // said: the person's own words, restated; inferred: what the session concluded or chose itself.
  readonly basis: "said" | "inferred";
  // Whether the person had the card on her screen.
  readonly seen: boolean;
};
// An action with an effect, which the session proposes and the person answers.
export type Proposed = Placed & {
  readonly kind: "action";
  readonly act: "rename" | "plan";
  readonly title: string;
  readonly text: string;
  readonly value: string;
  readonly state: "asks" | "done" | "declined";
  // The ID of what the action made, for a plan its task.
  readonly made: string | null;
};
type ChatItem = Topic | Said | Noticed | Recorded | Proposed;

// A project's chat, as the prototype's server makes it up.
export interface Chat {
  readonly project: string;
  readonly agent: string;
  readonly state: "asks" | "working" | "idle";
  readonly status: string;
  readonly items: readonly ChatItem[];
  // What the talk left open, as the session lists it.
  readonly open: readonly string[];
}

export const readChat = (project: string) => call<Chat>("chat-read", { project });
export const sayInChat = (project: string, text: string) => call("chat-say", { project, text });
// Stops the turn that runs; answers whether one ran.
export const stopTurn = (project: string) => call("chat-stop", { project });
export const answerProposal = (project: string, item: string, accept: boolean) =>
  call("chat-act", { project, item, accept });
export const markSeen = (project: string, items: readonly string[]) =>
  call("chat-seen", { project, items });
// A blank project under a dated default name; answers with that name.
export const newProject = async () =>
  (await call<{ readonly project: string }>("project-new")).project;
