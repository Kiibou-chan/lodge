import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const home = mkdtempSync(join(tmpdir(), "lodge-runner-help-"));
afterAll(() => rmSync(home, { recursive: true, force: true }));

// Only the entry shows that main hands the runner its environment and standard input.
test("runner_register_through_the_entry_reads_the_code_from_standard_input", async () => {
  const child = Bun.spawn(
    [
      process.execPath,
      resolve(import.meta.dir, "../../src/main.ts"),
      "runner",
      "register",
      "https://lodge.invalid",
    ],
    {
      cwd: home,
      env: { PATH: process.env["PATH"], HOME: home, XDG_CONFIG_HOME: join(home, "config") },
      stdin: new TextEncoder().encode("\n"),
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const [code, out, err] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  expect([code, out, err]).toEqual([
    2,
    "",
    "lodge runner register: no machine code on standard input; paste the code from the lodge page\n",
  ]);
  expect(readdirSync(join(home, "config", "lodge"))).toEqual([]);
  expect(existsSync(join(home, ".config"))).toBe(false);
});
