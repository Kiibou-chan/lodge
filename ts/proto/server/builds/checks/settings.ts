import type { OwnedArea, Owner } from "../../../shared/areas.ts";
import type { JudgedCheck } from "../../../shared/build.ts";
import { DEFAULT_TIMING, type Timing, timingKey } from "../../../shared/checkTiming.ts";

// What the checks read of Settings: the value of a key for a project, and a project's areas with
// who decides each.
export interface SettingsRead {
  readonly settingOf: (
    key: string,
    place: { readonly project: string | null },
  ) => { readonly value: string | null };
  readonly areasOf: (project: string | null) => readonly OwnedArea[];
}

const plain = (text: string) => text.trim().toLowerCase();

export function checkSettings(settings: SettingsRead) {
  return {
    // The checkpoint at which a check that needs a model runs in a project, or "off".
    timingOf: (project: string, check: JudgedCheck): Timing =>
      (settings.settingOf(timingKey(check), { project }).value as Timing | null) ??
      DEFAULT_TIMING[check],
    // Whose an area of a project is, by its name or ID; null for an area the project does not have.
    areaOwner(project: string, area: string): Owner | null {
      const named = settings
        .areasOf(project)
        .find((each) => plain(each.id) === plain(area) || plain(each.name) === plain(area));
      return named?.owner ?? null;
    },
  };
}
export type CheckSettings = ReturnType<typeof checkSettings>;
