import { describe, expect, test } from "bun:test";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canWrite, missingWorktreeFile, readWorktreeFile } from "../../server/builds/files.ts";
import { scratch } from "./fixtures.ts";

describe("worktree paths", () => {
  test("bounds the bytes read and rejects directories and outward symlinks", () =>
    scratch(async (path) => {
      const folder = join(path, "shelf");
      await mkdir(folder);
      await writeFile(join(folder, "seed.txt"), "peas and beans");
      await symlink("seed.txt", join(folder, "inside.txt"));
      await symlink("..", join(folder, "outside"));
      await writeFile(join(path, "notes.txt"), "spare seed notes");
      expect(await readWorktreeFile(folder, "inside.txt", 4)).toEqual({
        text: "peas",
        truncated: true,
      });
      expect(await readWorktreeFile(folder, ".")).toBeNull();
      expect(await readWorktreeFile(folder, "outside/notes.txt")).toBeNull();
    }));

  test("permits creating a file inside but refuses new files beneath outward and dangling links", () =>
    scratch(async (path) => {
      const folder = join(path, "shelf");
      await mkdir(folder);
      await symlink("..", join(folder, "outside"));
      await symlink("missing", join(folder, "dangling"));
      expect(canWrite(folder, "new/seed.txt")).toBe(true);
      expect(canWrite(folder, "outside/seed.txt")).toBe(false);
      expect(canWrite(folder, "dangling/seed.txt")).toBe(false);
    }));
});

test("distinguishes a deleted conflict file from an unreadable link", () =>
  scratch(async (folder) => {
    await symlink("missing.txt", join(folder, "link.txt"));
    expect(await missingWorktreeFile(folder, "missing.txt")).toBe(true);
    expect(await missingWorktreeFile(folder, "link.txt")).toBe(false);
  }));
