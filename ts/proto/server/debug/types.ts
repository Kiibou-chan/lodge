import type { Asked } from "../chats/asking.ts";
import type { Said } from "../chats/stream.ts";
import type { Verdict } from "../chats/types.ts";

// How a real session's turn started: what it was handed, under which instruction text (named by
// `rules`), and whether it continues the conversation of the turn before.
interface Started {
  readonly kind: "turn";
  readonly prompt: string;
  readonly rules: string;
  readonly resumed: boolean;
}
// How one check of a turn ended: what it looked at, and what it found.
export interface Checked extends Verdict {
  readonly kind: "checked";
  readonly of: "record" | "point" | "reply" | "assumed" | "entries" | "merged";
  // The record, the open point, or for a reply the text that was checked.
  readonly about: string;
  readonly title: string;
  // Whether what was checked waits for the person because of it.
  readonly waits: boolean;
}
// One thing a model did for a project's chat, as the debug view shows it: a step of the
// session's turn, or one question a check put to a model of its own.
type Trace =
  | Started
  | Said
  | { readonly kind: "failed"; readonly text: string }
  | ({ readonly kind: "check" } & Asked)
  | Checked;
// What the server notes as it happens; a turn's start comes with the instruction text itself.
export type Noted = Exclude<Trace, Started> | (Started & { readonly instructions: string });
export type Traced = Trace & { readonly at: string };
