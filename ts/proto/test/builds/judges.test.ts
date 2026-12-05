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

  test("the rules and choices prompt names the author, and takes about author as the author's choice", () =>
    scratch(async (path) => {
      let prompt = "";
      const checked = await judge(
        async (text) => {
          prompt = text;
          return {
            answer:
              '{"findings":[{"finding":"The label is the author\'s choice.","about":"author","choice":"c2"}]}',
            cost: { tokens: null, dollars: null },
          };
        },
        checkpoint(path, [], "step"),
        "rules-choices",
      );
      expect(prompt).toContain('"about": "author"');
      expect(prompt).not.toMatch(/\bshe\b|\bhers\b|\bher\b/u);
      expect(checked.found).toMatchObject([{ about: "hers", choice: "c2" }]);
    }));

  test("every judged prompt says what to leave out and says steps, not rows", () =>
    scratch(async (path) => {
      const prompts: string[] = [];
      for (const check of ["tests-judged", "agreed", "earlier-work", "rules-choices"] as const)
        await judge(
          async (text) => {
            prompts.push(text);
            return { answer: '{"findings":[]}', cost: { tokens: null, dollars: null } };
          },
          checkpoint(path, [], "step"),
          check,
        );
      for (const prompt of prompts) {
        expect(prompt).toContain("leave out style and wording");
        expect(prompt).not.toMatch(/\brows?\b/u);
      }
    }));
});
