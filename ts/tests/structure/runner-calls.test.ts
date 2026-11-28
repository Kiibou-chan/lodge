import { afterAll, expect, test } from "bun:test";
import { callViolations } from "./calls.ts";
import { plant, removePlanted } from "./plant.ts";

afterAll(removePlanted);

const BUN = "Bun only by direct property access in runner";
const TERMINAL = "pseudo-terminal outside runner/spawn.ts";
const OPTIONS = "spawn options not an object literal outside runner/spawn.ts";
const SOCKET = "WebSocket outside runner/websocket-link.ts";
const SHELL = "shell literal in runner";
const DOLLAR = "$";
test.each([
  ["src/runner/daemon.ts", "Bun.spawn([x])", "process spawning outside git"],
  ["src/runner/daemon.ts", "Bun.$`x`", "process spawning outside git"],
  ["src/runner/daemon.ts", "Bun.file(x)", "file reading outside git and cli"],
  ["src/runner/daemon.ts", "renameSync(x, y)", "file writing outside git"],
  ["src/runner/daemon.ts", "new Bun.Terminal(x)", TERMINAL],
  [
    "src/runner/daemon.ts",
    "Bun.spawn(x, { terminal: t })",
    `process spawning outside git; ${TERMINAL}`,
  ],
  ["src/git/a.ts", "Bun.spawn(x, { terminal: t })", TERMINAL],
  ["src/cli/a.ts", "new Bun.Terminal(x)", TERMINAL],
  ["src/runner/daemon.ts", "new WebSocket(x)", SOCKET],
  ["src/runner/daemon.ts", 'const s = "sh";', SHELL],
  ["src/runner/spawn.ts", 'Bun.spawn(["bash", x])', SHELL],
  ["src/runner/daemon.ts", "const c = `-c`;", SHELL],
  // Aliasing and computed access.
  ["src/runner/daemon.ts", 'Bun["spawn"](x);', BUN],
  ["src/runner/daemon.ts", "const { spawn } = Bun; spawn(x);", BUN],
  ["src/runner/daemon.ts", "const B = Bun; B.spawn(x);", BUN],
  ["src/runner/daemon.ts", "const s = Bun.spawn; s(x);", BUN],
  ["src/runner/spawn.ts", "const s = Bun.spawn; s(x);", BUN],
  ["src/runner/daemon.ts", 'new Bun["Terminal"](x);', BUN],
  ["src/runner/daemon.ts", "const { Terminal } = Bun; new Terminal(x);", BUN],
  ["src/cli/a.ts", 'new Bun["Terminal"](x);', TERMINAL],
  ["src/cli/a.ts", "const { Terminal } = Bun;", TERMINAL],
  ["src/runner/daemon.ts", "new globalThis.WebSocket(x);", "globalThis in runner"],
  ["src/runner/daemon.ts", "global.x;", "globalThis in runner"],
  ["src/runner/daemon.ts", "const W = WebSocket; new W(x);", SOCKET],
  ["src/api/a.ts", "new WebSocket(x);", SOCKET],
  ["src/cli/a.ts", "const W = WebSocket;", SOCKET],
  // Terminal options.
  ["src/git/a.ts", 'Bun.spawn(x, { "terminal": t });', TERMINAL],
  ["src/git/a.ts", 'Bun.spawn(x, { ["terminal"]: t });', TERMINAL],
  ["src/git/a.ts", "Bun.spawn({ cmd: x, terminal: t });", TERMINAL],
  ["src/git/a.ts", "const o = { terminal: t }; Bun.spawn(x, o);", OPTIONS],
  ["src/git/a.ts", "Bun.spawn(x, { ...o });", OPTIONS],
  ["src/git/a.ts", "Bun.spawnSync(o);", OPTIONS],
  // Shells by name and -c forms.
  ["src/runner/daemon.ts", 'const s = "/bin/sh";', SHELL],
  ["src/runner/daemon.ts", 'const s = "zsh";', SHELL],
  ["src/runner/daemon.ts", 'const s = "/usr/bin/dash";', SHELL],
  ["src/runner/daemon.ts", 'const s = "-lc";', SHELL],
  ["src/runner/daemon.ts", 'const s = "-cx";', SHELL],
  ["src/runner/daemon.ts", `const s = \`${DOLLAR}{y}sh\`;`, SHELL],
  ["src/runner/daemon.ts", `const s = \`-c${DOLLAR}{y}\`;`, SHELL],
  // fetch only through RunnerIo.
  ["src/runner/daemon.ts", "fetch(x);", "fetch in runner outside RunnerIo"],
  ["src/runner/daemon.ts", "const f = fetch;", "fetch in runner outside RunnerIo"],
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
          Bun.spawn(x, { terminal: t }); new Bun.Terminal(x); Bun.spawn({ ...o });`,
        "src/runner/config-file.ts": `Bun.file(x); readFileSync(x); mkdirSync(x);
          openSync(x, "wx"); renameSync(x, y); writeSync(f, x); unlinkSync(x);`,
        "src/runner/websocket-link.ts": "new WebSocket(x); const W = WebSocket;",
        "src/runner/daemon.ts": `const a = ["-p", "--cloud", "shell", "--config", "ssh-key", "push"];
          io.fetch(x); const t: typeof fetch = io.fetch; let w: WebSocket; Bun.env.HOME;`,
        "src/runner/serve.ts": "interface Io { readonly fetch: typeof fetch; open(): WebSocket }",
        "src/git/a.ts": 'Bun.spawnSync(["git", x], { env: { ...process.env }, stdout: "pipe" });',
      }),
    ),
  ).toEqual([]);
});
