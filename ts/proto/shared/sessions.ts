// How a session is run: which model the Claude command line is started with, and at which effort.
// The server and the page both read the names from here.

// The kinds of session lodge starts: the project's chat, a plan's own chat, the coordinator of a
// plan's build, a builder, and a check of what a session wrote.
export type SessionKind = "chat" | "planning" | "coordinator" | "building" | "checks";
export const SESSION_KINDS: readonly SessionKind[] = [
  "chat",
  "planning",
  "coordinator",
  "building",
  "checks",
];

// The names the command line takes for `--model` and `--effort`.
export const MODELS = ["haiku", "sonnet", "opus"] as const;
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

// What a session ran with. A null effort is the command line's own default.
export interface Ran {
  readonly model: string;
  readonly effort: string | null;
}

// What becomes of a model and an effort a planner suggests for a row: taken with the plan's go,
// shown beside the row only, or not asked of the planner at all.
export const SUGGESTION_USES = ["use", "show", "off"] as const;
export type SuggestionUse = (typeof SUGGESTION_USES)[number];

// The keys of the settings that say how a run is done.
export const modelKey = (kind: SessionKind) => `session.${kind}.model`;
export const effortKey = (kind: SessionKind) => `session.${kind}.effort`;
export const SUGGESTIONS_KEY = "session.suggestions";
// Whether a build runs without the author: "on" or "off".
export const WITHOUT_KEY = "build.without";

// Where the value of a setting that holds came from.
export type SettingFrom =
  | { readonly kind: "row" | "project" | "all" | "default" }
  | { readonly kind: "suggestion"; readonly why: string }
  | { readonly kind: "plan"; readonly of: string; readonly name: string };
export interface Setting {
  // Null where nothing says, which for an effort is the command line's own default.
  readonly value: string | null;
  readonly from: SettingFrom;
}

export const MODEL_NAMES: Readonly<Record<string, string>> = {
  haiku: "Haiku",
  sonnet: "Sonnet",
  opus: "Opus",
};
export const EFFORT_NAMES: Readonly<Record<string, string>> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Very high",
  max: "Highest",
};
// How a run reads on the page, such as "Sonnet, high effort".
export const ranWords = ({ model, effort }: Ran) =>
  `${MODEL_NAMES[model] ?? model}, ${effort === null ? "default effort" : `${(EFFORT_NAMES[effort] ?? effort).toLowerCase()} effort`}`;
