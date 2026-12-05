import { describe, expect, test } from "bun:test";
import { mkdir, realpath, rename, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openProjectFile } from "../../../server/folders/open.ts";
import { temporary } from "../fixture.ts";

describe("opening project files", () => {
  test("opens an ordinary file without a Linux platform requirement", () =>
    temporary(async (temp) => {
      const file = join(temp, "shelf.txt");
      await writeFile(file, "Seed jars");
      const path = await realpath(file);
      const platform = Object.getOwnPropertyDescriptor(process, "platform");
      if (!platform) throw new Error("Missing platform descriptor");
      const pending = (() => {
        Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
        try {
          return openProjectFile(path);
        } finally {
          Object.defineProperty(process, "platform", platform);
        }
      })();
      const opened = await pending;
      await opened.close();
    }));

  test("refuses a parent symlink installed after the path was resolved", () =>
    temporary(async (temp) => {
      const notes = join(temp, "notes");
      const moved = join(temp, "moved");
      await mkdir(notes);
      await writeFile(join(notes, "shelf.txt"), "Seed jars");
      const validated = await realpath(join(notes, "shelf.txt"));
      const ordinary = await openProjectFile(validated);
      try {
        expect(await ordinary.readFile({ encoding: "utf8" })).toBe("Seed jars");
      } finally {
        await ordinary.close();
      }
      await rename(notes, moved);
      await symlink(moved, notes);
      await expect(openProjectFile(validated)).rejects.toThrow();
    }));
  test("refuses a leaf symlink installed after the path was resolved", () =>
    temporary(async (temp) => {
      const file = join(temp, "shelf.txt");
      const moved = join(temp, "moved.txt");
      await writeFile(file, "Seed jars");
      const validated = await realpath(file);
      await rename(file, moved);
      await symlink(moved, file);
      await expect(openProjectFile(validated)).rejects.toThrow("because it is a link");
    }));
});
