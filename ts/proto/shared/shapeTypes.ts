// What a shape of the code says beyond its files: what each thing is, what it uses, and where the
// paths through the code start. Every part of it is optional, so that a shape written before still
// reads.

import type { Term } from "./shapeTerms.ts";

// What a thing of a shape of the code is.
export type ThingKind = "function" | "class" | "data" | "screen" | "table" | "test" | "other";
export const THING_KINDS: readonly ThingKind[] = [
  "function",
  "class",
  "data",
  "screen",
  "table",
  "test",
  "other",
];
// Whether a thing is written anew, changed, or there already and only used.
export type ThingState = "new" | "changed" | "exists";
export const THING_STATES: readonly ThingState[] = ["new", "changed", "exists"];
// A field of a data thing. `type` is in plain words ("number", "list of Loan"); where it names a
// data thing as a reference does, the field holds one or a list of it, and "id of Loan" points to
// one without holding it. `state` says how a changed structure changes the field.
export type FieldState = "new" | "changed" | "removed";
export const FIELD_STATES: readonly FieldState[] = ["new", "changed", "removed"];
export interface Field {
  readonly name: string;
  readonly type?: string;
  readonly text: string;
  readonly state?: FieldState;
}
// One parameter of a signature: its name and its type as a term.
export interface Param {
  readonly name: string;
  readonly type: Term;
}
// What a name that another step or another part uses promises, in a neutral form that each
// project projects into its language. `returns` is absent where nothing comes back, `fails` names
// the kinds of failure it can end with, `later` says the result arrives later than the call, and
// `written` is the signature in the project's own language, for what the neutral form cannot say.
export interface Signature {
  readonly params: readonly Param[];
  readonly returns?: Term;
  readonly fails?: readonly string[];
  readonly later?: boolean;
  readonly written?: string;
}
// One module, class, function, or data structure of a file of the shape. The references in
// `uses`, `takes`, and `returns` name another thing: by its name where that is unique in the
// shape, else as `path:name`; a thing of another plan's shape as `<plan ID>:path:name`; a thing
// outside the code by its name in the shape's `outside`.
export interface ShapeThing {
  readonly name: string;
  // What it is for, in one line.
  readonly text: string;
  // The step that writes it.
  readonly step?: string;
  readonly kind?: ThingKind;
  readonly state?: ThingState;
  readonly uses?: readonly string[];
  // The data things it takes as input, and those it gives back.
  readonly takes?: readonly string[];
  readonly returns?: readonly string[];
  readonly fields?: readonly Field[];
  // For a name that another step or part uses: what it promises.
  readonly signature?: Signature;
  // Where a data thing is kept, such as a table or a file format; absent where it is only passed
  // around.
  readonly stored?: string;
}
// Something outside the code that the shape uses: a database, the network, a library.
export interface Outside {
  readonly name: string;
  readonly text: string;
}
// How a person or the system starts something in the code.
export type EntryHow = "endpoint" | "command" | "click" | "timer" | "test";
export const ENTRY_HOWS: readonly EntryHow[] = ["endpoint", "command", "click", "timer", "test"];
// Where a path through the code starts: its name, such as an address or a command line, how it
// starts, the things it calls first, and the lines of the plan's contract it serves, counted
// from 1.
export interface ShapeEntry {
  readonly name: string;
  readonly how: EntryHow;
  readonly uses: readonly string[];
  readonly lines?: readonly number[];
}
