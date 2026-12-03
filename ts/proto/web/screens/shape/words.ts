import {
  Box,
  Braces,
  Circle,
  FlaskConical,
  type LucideIcon,
  Monitor,
  SquareFunction,
  Table,
} from "lucide-preact";
import type { Name } from "../../../shared/shapeMap.ts";
import type { EntryHow, ThingKind, ThingState } from "../../../shared/shapeTypes.ts";

export const KINDS: Readonly<
  Record<ThingKind, { readonly word: string; readonly icon: LucideIcon }>
> = {
  function: { word: "Function", icon: SquareFunction },
  class: { word: "Class", icon: Box },
  data: { word: "Data", icon: Braces },
  screen: { word: "Screen", icon: Monitor },
  table: { word: "Table", icon: Table },
  test: { word: "Test", icon: FlaskConical },
  other: { word: "Other", icon: Circle },
};

export const STATES: Readonly<Record<ThingState, string>> = {
  new: "New",
  changed: "Changed",
  exists: "Already there",
};

export const HOWS: Readonly<Record<EntryHow, string>> = {
  endpoint: "Endpoint",
  command: "Command",
  click: "Click",
  timer: "Timer",
  test: "Test",
};

// What a name is called where it stands alone: with its file, or with the plan it comes from.
export const placeOf = (name: Name): string =>
  name.side === "outside"
    ? "Outside the code"
    : name.side === "other"
      ? `${name.path ?? ""}, from ${name.planName ?? ""}`
      : (name.path ?? "");

// The text put into the chat box for a name, and for a line from one name to another.
export const nameRef = (name: Name) =>
  name.side === "other"
    ? `\`${name.plan}:${name.path}:${name.bare}\``
    : name.path
      ? `\`${name.path}:${name.bare}\``
      : `\`${name.bare}\``;
