import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

test("every_e2e_file_that_makes_a_project_removes_it_after_all", () => {
  const missing = readdirSync(import.meta.dir)
    .filter((name) => name.endsWith(".test.ts"))
    .filter((name) => {
      const text = readFileSync(join(import.meta.dir, name), "utf8");
      return (
        /\bproject\b[^;]*from "\.\/project\.ts"/u.test(text) &&
        !text.includes("afterAll(cleanupProjects)")
      );
    });
  expect(missing).toEqual([]);
});
