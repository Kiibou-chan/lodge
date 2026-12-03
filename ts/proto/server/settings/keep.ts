import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Area } from "../../shared/areas.ts";

// The settings as the prototype keeps them between runs: the values set at each scope, by the
// scope's key, and the areas the author added, for all projects ("all") or by project.
export interface KeptSettings {
  readonly values: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly areas: Readonly<Record<string, readonly Area[]>>;
}
const NO_SETTINGS: KeptSettings = { values: {}, areas: {} };
// Outside the repository, beside the person's chats.
const FOLDER = join(process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"), "lodge-prototype");
const FILE = join(FOLDER, "settings.json");

export const settingKeep = {
  async all(): Promise<KeptSettings> {
    const file = Bun.file(FILE);
    return (await file.exists())
      ? { ...NO_SETTINGS, ...((await file.json()) as Partial<KeptSettings>) }
      : NO_SETTINGS;
  },
  async save(settings: KeptSettings) {
    await mkdir(FOLDER, { recursive: true });
    await Bun.write(FILE, JSON.stringify(settings, null, 1));
  },
};
