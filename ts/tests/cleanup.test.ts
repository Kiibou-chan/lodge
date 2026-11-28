import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

// Bun runs a hook registered while a helper module loads only for the first test file that
// imports it in a process, so a helper exports its clean-up and each test file registers it.
const home = resolve(import.meta.dir, "..");
// Each test helper that makes temporary folders, with the clean-up a test file importing it
// registers; null for a helper whose exported function registers its hooks in the calling file.
const CLEANUPS: Readonly<Record<string, string | null>> = {
  "tests/e2e/project.ts": "cleanupProjects",
  "tests/git/isolated.ts": null,
  "tests/git/repos.ts": "removeTemporaryFolders",
  "tests/hook/repository.ts": "removeHookProjects",
  "tests/runner/agent-world.ts": null,
  "tests/runner/runner-io.ts": "cleanup",
  "tests/structure/plant.ts": "removePlanted",
};
const MAKES_FOLDER = /\bmkdtemp(?:Sync)?\(/u;
const MAKES_TEMPORARY_FOLDER = /\bmkdtemp(?:Sync)?\(\s*(?:join\(\s*tmpdir\(\)|`\$\{tmpdir\(\)\})/u;
const HOOK = /\b(?:after|before)(?:Each|All)\(/u;

function files(folder: string): string[] {
  return readdirSync(join(home, folder), { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".ts"))
    .map((path) => join(folder, path))
    .sort();
}
const all = [...files("tests"), ...files("scripts")];
const text = (path: string) => readFileSync(join(home, path), "utf8");
const isTest = (path: string) => path.endsWith(".test.ts");
const helpers = all.filter((path) => path.startsWith("tests/") && !isTest(path));
function imported(path: string): string[] {
  return [...text(path).matchAll(/(?:from|import)\s+"(\.\.?\/[^"]+\.ts)"/gu)]
    .map((match) => relative(home, resolve(home, dirname(path), match[1] ?? "")))
    .filter((target) => existsSync(join(home, target)));
}
function reachable(path: string): Set<string> {
  const seen = new Set<string>();
  const next = imported(path);
  for (let item = next.pop(); item !== undefined; item = next.pop())
    if (!seen.has(item)) {
      seen.add(item);
      next.push(...imported(item));
    }
  return seen;
}
// Exported functions of the helpers that register a test hook in their caller's file.
const registrars = helpers.flatMap((path) =>
  [...text(path).matchAll(/^export function (\w+)\([\s\S]*?^\}/gmu)]
    .filter((match) => HOOK.test(match[0]))
    .map((match) => match[1] ?? ""),
);

test("every_test_helper_that_makes_a_folder_is_listed_with_its_clean_up", () => {
  expect(helpers.filter((path) => MAKES_FOLDER.test(text(path)))).toEqual(Object.keys(CLEANUPS));
  const unexported = Object.entries(CLEANUPS).filter(
    ([path, name]) => name !== null && !text(path).includes(`export function ${name}(`),
  );
  expect(unexported).toEqual([]);
});

test("no_helper_that_makes_folders_registers_a_hook_while_it_loads", () => {
  const calls = new RegExp(`^(?:(?:after|before)(?:Each|All)|${registrars.join("|")})\\(`, "mu");
  expect(registrars).toContain("isolateGit");
  expect(Object.keys(CLEANUPS).filter((path) => calls.test(text(path)))).toEqual([]);
});

test("every_test_file_registers_the_clean_up_of_each_helper_it_reaches", () => {
  const missing = all.filter(isTest).flatMap((path) =>
    [...reachable(path)]
      .map((helper) => CLEANUPS[helper])
      .filter((name): name is string => typeof name === "string")
      .filter((name) => !new RegExp(`\\bafter(?:Each|All)\\(${name}\\)`, "u").test(text(path)))
      .map((name) => `${path}: ${name}`),
  );
  expect(missing).toEqual([]);
});

test("every_test_file_that_makes_a_temporary_folder_removes_it", () => {
  const leaking = all
    .filter(isTest)
    .filter((path) => MAKES_TEMPORARY_FOLDER.test(text(path)))
    .filter(
      (path) =>
        !/\brm(?:Sync)?\(/u.test(text(path)) ||
        !/\bafter(?:Each|All)\(|\bfinally\b/u.test(text(path)),
    );
  expect(leaking).toEqual([]);
});
