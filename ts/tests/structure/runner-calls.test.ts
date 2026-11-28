import { expect, test } from "bun:test";
import { callViolations } from "./calls.ts";
import { plant } from "./plant.ts";

test.each([
  ["src/runner/daemon.ts", "Bun.spawn(x)", "process spawning outside git"],
  ["src/runner/daemon.ts", "Bun.$`x`", "process spawning outside git"],
  ["src/runner/daemon.ts", "Bun.file(x)", "file reading outside git and cli"],
  ["src/runner/daemon.ts", "renameSync(x, y)", "file writing outside git"],
  ["src/runner/daemon.ts", "new Bun.Terminal(x)", "pseudo-terminal outside runner/spawn.ts"],
  [
    "src/runner/daemon.ts",
    "Bun.spawn(x, { terminal: t })",
    "process spawning outside git; pseudo-terminal outside runner/spawn.ts",
  ],
  ["src/git/a.ts", "Bun.spawn(x, { terminal: t })", "pseudo-terminal outside runner/spawn.ts"],
  ["src/cli/a.ts", "new Bun.Terminal(x)", "pseudo-terminal outside runner/spawn.ts"],
  ["src/runner/daemon.ts", "new WebSocket(x)", "WebSocket outside runner/websocket-link.ts"],
  ["src/runner/daemon.ts", 'const s = "sh";', "shell literal in runner"],
  ["src/runner/spawn.ts", 'Bun.spawn(["bash", x])', "shell literal in runner"],
  ["src/runner/daemon.ts", "const c = `-c`;", "shell literal in runner"],
])("runner_confinement %p %p", (path, code, messages) => {
  expect(callViolations(plant({ [path]: code }))).toEqual(
    messages.split("; ").map((m) => `${path}:1: ${m}`),
  );
});
test("runner_confined_calls_are_allowed_in_their_module", () => {
  expect(
    callViolations(
      plant({
        "src/runner/spawn.ts": `Bun.spawn(x, { detached: true }); Bun.spawnSync(x);
          Bun.spawn(x, { terminal: t }); new Bun.Terminal(x);`,
        "src/runner/config-file.ts": `Bun.file(x); readFileSync(x); mkdirSync(x);
          openSync(x, "wx"); renameSync(x, y); writeSync(f, x); unlinkSync(x);`,
        "src/runner/websocket-link.ts": "new WebSocket(x);",
        "src/runner/daemon.ts": 'fetch(x); const a = ["-p", "--cloud", "shell", "-cx"];',
      }),
    ),
  ).toEqual([]);
});
