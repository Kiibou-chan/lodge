import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

// One section of an area of the specification: a heading and the entries read under it.
export interface Section {
  readonly name: string;
  readonly entries: readonly string[];
}
// An area's sections, and whether the person took them or they are still a proposal.
export interface Sectioned {
  readonly accepted: boolean;
  readonly sections: readonly Section[];
}
// By project, then by the area's name. The server has no sections on an area, so the prototype
// keeps them between runs.
export type KeptSections = Readonly<Record<string, Readonly<Record<string, Sectioned>>>>;

// Outside the repository, beside the person's chats.
const FOLDER = join(process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"), "lodge-prototype");
const FILE = join(FOLDER, "sections.json");

export const sectionKeep = {
  async all(): Promise<KeptSections> {
    const file = Bun.file(FILE);
    return (await file.exists()) ? ((await file.json()) as KeptSections) : {};
  },
  async save(sections: KeptSections) {
    await mkdir(FOLDER, { recursive: true });
    await Bun.write(FILE, JSON.stringify(sections, null, 1));
  },
};
