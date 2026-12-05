import { describe, expect, test } from "bun:test";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { judge } from "../../server/builds/checks/judges.ts";
import { checkpoint, scratch } from "./fixtures.ts";

describe("checkpoint prompt", () => {
  test("omits a test symlink pointing outside the worktree", () =>
    scratch(async (path) => {
      const folder = join(path, "shelf");
      await mkdir(folder);
      await writeFile(join(path, "notes.txt"), "mira's spare notes");
      await symlink("../notes.txt", join(folder, "shelf.test.ts"));
      let prompt = "";
      await judge(
        async (text) => {
          prompt = text;
          return { answer: '{"findings":[]}', cost: { tokens: null, dollars: null } };
        },
        checkpoint(folder, ["shelf.test.ts"]),
        "tests-judged",
      );
      expect(prompt).not.toContain("mira's spare notes");
    }));
});
