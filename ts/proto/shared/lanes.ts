// What runs now, as the page draws it: each session of a project as a lane over time, with bars
// for when it worked, when it waited for the author, and when it waited for another session.
// The server works the lanes out from a chat's list of events; the page only draws them.

// The project's chat, a plan's own chat, the builder of a part, and the checks of what a session
// wrote.
export type LaneKind = "chat" | "planning" | "building" | "checks";

// One call a session made while it worked, by its tool and what it names.
export interface LaneCall {
  readonly at: string;
  readonly tool: string;
  readonly target: string;
}

// One thing that waits for the author, with what answers it on the page.
// proposal: a contract, plan, or shape of the code, or the roadmap, which she gives the go.
// look: a built step she looks at. asks: a builder asked something or failed. point: a question
// of a chat's session.
export type Ask =
  | { readonly kind: "proposal"; readonly id: string; readonly text: string }
  | { readonly kind: "look" | "asks"; readonly step: string; readonly text: string }
  | { readonly kind: "point"; readonly id: string; readonly text: string };

// A stretch of a lane. A bar that still goes on has no end.
interface Stretch {
  readonly from: string;
  readonly to: string | null;
  readonly text: string;
}
// work: the session worked; `calls` is what it did, and a builder's bar names its step.
// author: something of it waits for the author. session: it waits for the lane `on` names.
export type Bar =
  | (Stretch & {
      readonly kind: "work";
      readonly calls: readonly LaneCall[];
      readonly step?: string;
    })
  | (Stretch & { readonly kind: "author"; readonly asks: readonly Ask[] })
  | (Stretch & { readonly kind: "session"; readonly on: string });

// How a lane stands now, in one line.
export interface LaneState {
  readonly kind: "working" | "author" | "session" | "idle";
  readonly text: string;
}

export interface Lane {
  // Unique across projects: the project, then the lane's own key.
  readonly key: string;
  readonly project: string;
  readonly kind: LaneKind;
  // What the lane is called in full, and the plan's name alone where it is a plan's.
  readonly name: string;
  readonly subject: string;
  readonly state: LaneState;
  // The plan whose chat or builder it is; null for the project's chat and its checks.
  readonly of: string | null;
  readonly bars: readonly Bar[];
}

export const laneKey = (project: string, kind: LaneKind, of: string | null) =>
  `${project}\n${kind}${of === null ? "" : `\n${of}`}`;
