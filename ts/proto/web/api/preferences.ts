import { call } from "./client.ts";

// What a check found about a working preference when it was saved. fixed: it asks for something
// no preference can change, so no session is given it.
interface PreferenceFinding {
  readonly kind: "fixed" | "project" | "conflict";
  readonly text: string;
}
// One sentence on how sessions work with the person (answered by the prototype's server).
export interface Preference {
  readonly id: string;
  readonly text: string;
  readonly finding?: PreferenceFinding;
  // Whether its check still runs.
  readonly checking?: boolean;
}
export interface Preferences {
  // Whether a real session answers in the chats, and so reads the preferences.
  readonly live: boolean;
  readonly all: readonly Preference[];
  // Those of the project asked for; empty where none was.
  readonly project: readonly Preference[];
}

export const readPreferences = (project: string | null) =>
  call<Preferences>("preferences-read", project === null ? {} : { project });
// `project` null keeps the sentence for all projects.
export const addPreference = (text: string, project: string | null) =>
  call("preference-add", project === null ? { text } : { text, project });
export const editPreference = (id: string, text: string) => call("preference-edit", { id, text });
export const movePreference = (id: string, project: string | null) =>
  call("preference-move", project === null ? { id } : { id, project });
export const removePreference = (id: string) => call("preference-remove", { id });
