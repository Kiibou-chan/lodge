import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Preference } from "./types.ts";

// Outside the repository: a preference is the person's own words and is never checked in.
const FOLDER = join(process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"), "lodge-prototype");
const FILE = join(FOLDER, "preferences.json");

// The working preferences kept between runs of the prototype, in one file.
export const preferenceKeep = {
  async all(): Promise<Preference[]> {
    const file = Bun.file(FILE);
    return (await file.exists()) ? ((await file.json()) as Preference[]) : [];
  },
  async save(preferences: readonly Preference[]) {
    await mkdir(FOLDER, { recursive: true });
    await Bun.write(FILE, JSON.stringify(preferences, null, 1));
  },
};
