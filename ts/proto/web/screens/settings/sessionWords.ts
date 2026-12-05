import type { Owner } from "../../../shared/areas.ts";
import {
  EFFORT_NAMES,
  MODEL_NAMES,
  type SessionKind,
  type Setting,
  type SettingFrom,
  type SuggestionUse,
} from "../../../shared/sessions.ts";

// The kinds of session as the settings name them, with what each does.
export const KIND_WORDS: Readonly<Record<SessionKind, { name: string; what: string }>> = {
  chat: { name: "Project chat", what: "Asks you about the project and names its parts" },
  planning: { name: "Planning", what: "Works out the plan of a part or a subpart" },
  coordinator: {
    name: "Build coordinator",
    what: "Starts the builders of a plan, answers their questions, and asks you what it cannot answer",
  },
  building: { name: "Building", what: "Builds one step of a plan" },
  checks: { name: "Checks", what: "Checks what a session wrote" },
};
export const OWNER_WORDS: Readonly<Record<Owner, string>> = {
  author: "You",
  session: "The session",
};
export const USE_WORDS: Readonly<Record<SuggestionUse, string>> = {
  use: "Used once you approve the plan",
  show: "Shown beside the step only",
  off: "Not asked for",
};

export const modelName = (value: string | null) =>
  value === null ? "Default" : (MODEL_NAMES[value] ?? value);
export const effortName = (value: string | null) =>
  value === null ? "Default" : (EFFORT_NAMES[value] ?? value);

// Where a value that holds was set, as the end of "set …".
export function fromWords(from: SettingFrom): string {
  switch (from.kind) {
    case "row":
      return "for this step";
    case "suggestion":
      return "by the planner's suggestion";
    case "plan":
      return `for the plan of “${from.name}”`;
    case "project":
      return "for this project";
    case "all":
      return "for all projects";
    default:
      return "by the prototype";
  }
}

// The choice that keeps what holds above, such as "As above (Sonnet)".
export const aboveWords = (above: Setting, name: (value: string | null) => string) =>
  `As above (${name(above.value)})`;
