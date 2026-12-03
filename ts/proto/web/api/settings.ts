import type { OwnedArea } from "../../shared/areas.ts";
import type { Setting } from "../../shared/sessions.ts";
import { call } from "./client.ts";

// Where a setting is read or set: all projects (no project), a project, a plan, or a row.
export interface SettingPlace {
  readonly project: string | null;
  readonly plan?: string;
  readonly row?: string;
}
// A key as one scope reads it: its own value, and what would hold without it.
export interface ScopeValue {
  readonly own: string | null;
  readonly above: Setting;
}
export interface ScopeSettings {
  readonly values: Readonly<Record<string, ScopeValue>>;
  // The areas of detail questions with who decides each; empty below a project.
  readonly areas: readonly (OwnedArea & ScopeValue)[];
}

const placed = ({ project, plan, row }: SettingPlace) => ({
  ...(project === null ? {} : { project }),
  ...(plan === undefined ? {} : { plan }),
  ...(row === undefined ? {} : { row }),
});

export const readSettings = (place: SettingPlace) =>
  call<ScopeSettings>("settings-read", placed(place));
// `value` null clears the setting at this scope, so that the one above holds.
export const setSetting = (place: SettingPlace, key: string, value: string | null) =>
  call<ScopeSettings>("setting-set", { ...placed(place), key, value });
export const addArea = (project: string | null, name: string, what: string) =>
  call<ScopeSettings>("area-add", { ...placed({ project }), name, what });
