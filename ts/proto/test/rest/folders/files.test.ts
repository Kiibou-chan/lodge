import { describe, expect, test } from "bun:test";
import { mkdir, rename, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { projectFiles } from "../../../server/folders/files.ts";
import { repository } from "../fixture.ts";

function linkedNotes(use: (folder: string) => Promise<void>) {
  return repository(async (folder, git) => {
    const notes = join(folder, "notes");
    const outside = join(folder, "..", "greenhouse");
    await mkdir(notes);
    await writeFile(join(notes, "config.txt"), "shelf");
    git("add", "notes/config.txt");
    await rename(notes, outside);
    await symlink(outside, notes);
    await use(folder);
  });
}

describe("project files", () => {
  test("omits tracked files beneath a parent link that leaves the project", () =>
    linkedNotes(async (folder) => {
      expect((await projectFiles.list(folder)).files).toEqual([]);
    }));

  test("search refuses the same external target as direct reads", () =>
    linkedNotes(async (folder) => {
      await expect(projectFiles.read(folder, "notes/config.txt")).rejects.toThrow("outside");
      expect(await projectFiles.search(folder, "shelf")).toEqual({ hits: [], more: 0 });
    }));

  test("reads line ranges and searches visible tracked files", () =>
    repository(async (folder, git) => {
      await writeFile(join(folder, "shelf.txt"), "Seed jars\nGarden SEEDS\n");
      await writeFile(join(folder, ".gitignore"), "private.txt\n");
      await writeFile(join(folder, "private.txt"), "seeds");
      await writeFile(join(folder, ".notes"), "seeds");
      git("add", "shelf.txt");
      expect(await projectFiles.list(folder)).toEqual({ files: ["shelf.txt"], more: 0 });
      expect(await projectFiles.read(folder, "shelf.txt", 2)).toEqual({
        path: "shelf.txt",
        from: 2,
        text: "Garden SEEDS\n",
        more: 0,
      });
      expect(await projectFiles.search(folder, "seeds")).toEqual({
        hits: [{ path: "shelf.txt", line: 2, text: "Garden SEEDS" }],
        more: 0,
      });
      await expect(projectFiles.read(folder, ".notes")).rejects.toThrow("hidden");
      await expect(projectFiles.read(folder, "private.txt")).rejects.toThrow("ignored");
    }));
  test("refuses paths outside the project before reading them", () =>
    repository(async (folder) => {
      const outside = join(folder, "..", "greenhouse.txt");
      await writeFile(outside, "Seed jars");
      await expect(projectFiles.read(folder, "../greenhouse.txt")).rejects.toThrow("outside");
      await expect(projectFiles.read(folder, outside)).rejects.toThrow("inside");
    }));
});
