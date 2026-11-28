import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const home = mkdtempSync(join(tmpdir(), "lodge-runner-help-"));
afterAll(() => rmSync(home, { recursive: true, force: true }));
async function lodge(...argv: string[]) {
  const child = Bun.spawn(
    [process.execPath, resolve(import.meta.dir, "../../src/main.ts"), ...argv],
    {
      cwd: home,
      env: { PATH: process.env["PATH"], HOME: home, XDG_CONFIG_HOME: join(home, "config") },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const [code, out, err] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code, out, err };
}

test("runner_help_through_the_entry_prints_the_verbs", async () => {
  const { code, out, err } = await lodge("runner", "--help");
  expect([code, err]).toEqual([0, ""]);
  expect(out.startsWith("usage: lodge runner <verb>\n")).toBe(true);
  for (const verb of ["register <server-url> <code>", "add-project <project> <folder>", "list"])
    expect(out).toContain(`  ${verb}`);
});
test("runner_list_before_register_says_to_register", async () => {
  const { code, out, err } = await lodge("runner", "list");
  expect([code, out]).toEqual([2, ""]);
  expect(err).toBe(
    `lodge runner list: no runner config at ${join(home, "config", "lodge", "runner.json")}; register this machine with lodge runner register <server-url> <code>\n`,
  );
  expect(existsSync(join(home, "config"))).toBe(false);
});
