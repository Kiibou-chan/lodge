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
import type { Name, ShapeGraph } from "../../../shared/shapeMap.ts";
import { typeOf } from "../../../shared/shapeRefs.ts";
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

// How a name changed since the shape's go, where it changed after one.
export const SINCE = {
  new: "New since it was approved",
  changed: "Changed since it was approved",
  removed: "Taken out since it was approved",
} as const;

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

// A field's type as the page shows it: a thing it names by its bare name, with the part it comes
// from where that is another plan: "list of Variety from Catalogue".
export function typeWords(type: string, graph: ShapeGraph): string {
  const found = typeOf(type, graph.resolve);
  if (!found) return type;
  const name = graph.names.get(found.target.key);
  const from = name?.side === "other" ? ` from ${name.planName}` : "";
  return type.replace(found.ref, `${name?.bare ?? found.target.name}${from}`);
}
