import type { Asked } from "../chats/asking.ts";
import type { Said } from "../chats/stream.ts";

// How a real session's turn started: what it was handed, under which instruction text (named by
// `rules`), and whether it continues the conversation of the turn before.
interface Started {
  readonly kind: "turn";
  readonly prompt: string;
  readonly rules: string;
  readonly resumed: boolean;
}
// One thing a model did for a project's chat, as the debug view shows it: a step of the
// session's turn, or one question a check put to a model of its own.
type Trace =
  | Started
  | Said
  | { readonly kind: "failed"; readonly text: string }
  | ({ readonly kind: "check" } & Asked);
// What the server notes as it happens; a turn's start comes with the instruction text itself.
export type Noted = Exclude<Trace, Started> | (Started & { readonly instructions: string });
export type Traced = Trace & { readonly at: string };
