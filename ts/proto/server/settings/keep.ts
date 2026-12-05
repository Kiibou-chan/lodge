import type { Area } from "../../shared/areas.ts";
import { snapshot } from "../snapshot.ts";

// The settings as the prototype keeps them between runs: the values set at each scope, by the
// scope's key, and the areas the author added, for all projects ("all") or by project.
export interface KeptSettings {
  readonly values: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly buildPermissions?: Readonly<
    Record<string, readonly import("../builds/approved.ts").Permission[]>
  >;
  readonly areas: Readonly<Record<string, readonly Area[]>>;
}
const NO_SETTINGS: KeptSettings = { values: {}, areas: {} };

const stored = snapshot<KeptSettings>("settings.json", NO_SETTINGS);

export const settingKeep = {
  async all(): Promise<KeptSettings> {
    return { ...NO_SETTINGS, ...(await stored.read()) };
  },
  save: stored.save,
};
