import type { Name } from "../../../shared/shapeMap.ts";
import type { EntryHow } from "../../../shared/shapeTypes.ts";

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
