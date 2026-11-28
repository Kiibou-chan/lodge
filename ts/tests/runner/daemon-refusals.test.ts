import { expect, test } from "bun:test";
import type { Refusal, Start } from "#core";
import { type DaemonDeps, LOCAL_AGENTS, Refused, type RunnerConfig } from "#runner";
import { BRIEF, CONFIG, connect, SESSION_TOKEN, settle, start, world } from "./daemon-world.ts";

async function refusal(
  changes: Partial<DaemonDeps>,
  frames: readonly Start[],
): Promise<{ reasons: (Refusal | undefined)[]; spawned: number; logged: string[] }> {
  const { runner, memory, logged } = world(changes);
  const server = connect(runner);
  await server.handshake();
  for (const each of frames) {
    server.send(each);
    await settle();
  }
  const reasons = server.got.flatMap((m) => (m.type === "refused" ? [m.reason] : []));
  return { reasons, spawned: memory.spawned.length, logged };
}
const config = (changes: Partial<RunnerConfig>): Partial<DaemonDeps> => ({
  config: { ...CONFIG, ...changes },
});

test.each<[string, Partial<DaemonDeps>, Partial<Start>, Refusal]>([
  ["a project the config does not map", {}, { project: "other" }, "unknown-project"],
  [
    "a project name only an object's prototype holds",
    config({ projects: { work: ["/srv/one"] } }),
    { project: "constructor" },
    "unknown-project",
  ],
  ["a folder naming another server", { folders: async () => null }, {}, "folder-mismatch"],
  [
    "an agent the config does not list",
    config({ agents: { codex: { executable: ["/opt/example/codex"], mode: "read-only" } } }),
    {},
    "agent-off",
  ],
  [
    "a cloud start while no cloud agent is wired",
    {},
    { agent: "cloud", token: null, mode: "" },
    "agent-off",
  ],
  ["a mode other than the config's", {}, { mode: "acceptEdits" }, "mode-off"],
  [
    "Codex in workspace-write",
    config({ agents: { codex: { executable: ["/opt/example/codex"], mode: "workspace-write" } } }),
    { agent: "codex", mode: "workspace-write", token: null },
    "mode-off",
  ],
  ["a local start without HOME", { env: { PATH: "/usr/bin" } }, {}, "agent-off"],
  ["a local start with a relative HOME", { env: { HOME: "home/example" } }, {}, "agent-off"],
  [
    "a start the agent refuses",
    {
      local: {
        ...LOCAL_AGENTS,
        codex: () => {
          throw new Refused("mode-off");
        },
      },
    },
    { agent: "codex", mode: "read-only", token: null },
    "mode-off",
  ],
  [
    "a start the spawner cannot run",
    {
      spawner: {
        pipe: () => {
          throw new Error('Executable not found in $PATH: "claude"');
        },
        terminal: () => {
          throw new Error("no terminal");
        },
      },
    },
    {},
    "agent-off",
  ],
])("the_daemon_refuses %p", async (_name, changes, startChanges, reason) => {
  const { reasons, spawned } = await refusal(changes, [start(startChanges)]);
  expect(reasons).toEqual([reason]);
  expect(spawned).toBe(0);
});
test("the_daemon_refuses_past_the_machine_limit", async () => {
  const { reasons, spawned } = await refusal(config({ limit: 1 }), [
    start({ session: "r-aaaaaa" }),
    start({ session: "r-cccccc" }),
  ]);
  expect(reasons).toEqual(["limit"]);
  expect(spawned).toBe(1);
});
test("the_daemon_refuses_busy_when_every_folder_runs_a_session", async () => {
  const { reasons, spawned } = await refusal(config({ projects: { work: ["/srv/one"] } }), [
    start({ session: "r-aaaaaa" }),
    start({ session: "r-cccccc" }),
  ]);
  expect(reasons).toEqual(["busy"]);
  expect(spawned).toBe(1);
});
test("the_daemon_refuses_a_second_start_of_a_live_session", async () => {
  const { reasons, spawned } = await refusal({}, [start(), start()]);
  expect(reasons).toEqual(["malformed"]);
  expect(spawned).toBe(1);
});
test.each<[string, Record<string, unknown>, Refusal]>([
  ["a depth above two", { depth: 3 }, "depth"],
  ["an unknown field", { folder: "/srv/elsewhere" }, "malformed"],
  ["an executable field", { executable: ["/bin/sh"] }, "malformed"],
  ["a missing token for a local agent", { token: null }, "malformed"],
  ["an empty brief", { brief: "" }, "malformed"],
  ["a brief over 1 MiB", { brief: "x".repeat(1024 * 1024 + 1) }, "brief-too-long"],
])("the_daemon_refuses_a_malformed_start %p", async (_name, changes, reason) => {
  const { runner, memory } = world();
  const server = connect(runner);
  await server.handshake();
  server.sendText(JSON.stringify({ ...start(), ...changes }));
  await settle();
  expect(server.got.slice(1)).toEqual([{ type: "refused", session: "r-aaaaaa", reason }]);
  expect(memory.spawned).toEqual([]);
  expect(server.closed).toBeNull();
});
test("a_malformed_frame_with_no_session_is_dropped_and_logged_without_its_body", async () => {
  const { runner, logged } = world();
  const server = connect(runner);
  await server.handshake();
  server.sendText(JSON.stringify({ type: "start", session: SESSION_TOKEN, brief: BRIEF }));
  server.sendText(JSON.stringify({ type: SESSION_TOKEN }));
  server.sendText("not json");
  await settle();
  expect(server.got.slice(1)).toEqual([]);
  expect(logged.length).toBeGreaterThanOrEqual(3);
  for (const line of logged) {
    expect(line.includes(SESSION_TOKEN)).toBe(false);
    expect(line.includes(BRIEF)).toBe(false);
  }
});
test("refusals_are_logged_with_the_start_and_without_its_token_or_brief", async () => {
  const { logged } = await refusal({}, [start({ project: "other" })]);
  expect(logged).toContain(
    "refused r-aaaaaa reason unknown-project task k-bbbbbb project other agent claude-code mode default starter person root k-bbbbbb depth 0",
  );
  for (const line of logged) {
    expect(line.includes(SESSION_TOKEN)).toBe(false);
    expect(line.includes(BRIEF)).toBe(false);
  }
});
