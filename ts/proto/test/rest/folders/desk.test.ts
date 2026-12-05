import { describe, expect, mock, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { folderDesk } from "../../../server/folders/desk.ts";
import { temporary } from "../fixture.ts";

function desk(of: Record<string, string> = {}) {
  const save = mock(async () => {});
  const noted = mock(() => {});
  return {
    folders: folderDesk({ kept: { home: null, of, waiting: [] }, save, noted }),
    save,
    noted,
  };
}

describe("folder desk", () => {
  test("refuses a file read for a project without a folder", () => {
    const { folders, noted } = desk();
    expect(() => folders.answer("file-read", { project: "garden", path: "seeds.txt" })).toThrow(
      "this project has no folder",
    );
    expect(noted).not.toHaveBeenCalled();
  });

  test("refuses a relative folder assignment without saving it", async () => {
    const { folders, save } = desk();
    await expect(
      folders.answer("folder-set", { project: "garden", path: "shelf" }),
    ).rejects.toThrow("not a full path");
    expect(save).not.toHaveBeenCalled();
  });

  test("refuses a regular file as a project folder", () =>
    temporary(async (temp) => {
      const { folders, save } = desk();
      const path = join(temp, "seeds.txt");
      await writeFile(path, "Seed jars");
      await expect(folders.answer("folder-set", { project: "garden", path })).rejects.toThrow(
        "No folder exists",
      );
      expect(save).not.toHaveBeenCalled();
    }));

  test("keeps a folder assignment when its project is renamed", () =>
    temporary(async (temp) => {
      const { folders, save } = desk();
      const path = join(temp, "shelf");
      await mkdir(path);
      await folders.answer("folder-set", { project: "garden", path });
      await folders.moved("garden", "seed-shelf");
      expect(await folders.answer("folders-read", { project: "garden" })).toEqual({
        home: null,
        folder: null,
        waits: false,
      });
      expect(save).toHaveBeenLastCalledWith({
        home: null,
        of: { "seed-shelf": path },
        waiting: [],
      });
    }));
});
