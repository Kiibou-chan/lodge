// A project's chat as its page shows it. The server keeps no conversation, so the prototype keeps
// made-up ones in memory; the records a chat wrote down are real records of the project.
interface Placed {
  readonly id: string;
  readonly at: string;
}
// A heading the session gives a stretch of the talk; the outline lists them.
type Topic = Placed & { readonly kind: "topic"; readonly title: string };
type Said = Placed & {
  readonly kind: "message";
  readonly by: "session" | "person";
  readonly text: string;
};
// A quiet line on what happened to the session, such as a stopped turn.
type Noticed = Placed & { readonly kind: "notice"; readonly text: string };
// A record the session wrote down where it came up.
type Recorded = Placed & {
  readonly kind: "record";
  // The decision's ID.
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
  // The new name, or the plan's title.
  readonly value: string;
  readonly state: "asks" | "done" | "declined";
  // The ID of what the action made, for a plan its task.
  readonly made: string | null;
};
export type ChatItem = Topic | Said | Noticed | Recorded | Proposed;

export interface Chat {
  readonly project: string;
  readonly agent: string;
  // asks: a proposal waits for her; working: a turn runs; idle: waits for her next message.
  readonly state: "asks" | "working" | "idle";
  readonly status: string;
  readonly items: readonly ChatItem[];
  // What the talk left open, as the session lists it.
  readonly open: readonly string[];
}
