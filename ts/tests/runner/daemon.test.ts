import { expect, spyOn, test } from "bun:test";
import { CLOSE, proof, runnerKey, serverKey } from "#core";
import { isFolder } from "#git";
import { bunSpawner, deniedTools, lodgeLine, userMessage } from "#runner";
import {
  BRIEF,
  CONFIG,
  connect,
  ENV,
  SESSION_TOKEN,
  settle,
  start,
  world,
} from "./daemon-world.ts";
import { FakeTimers } from "./fake-timers.ts";

test("a_wrong_server_proof_closes_before_any_start_is_read_and_sends_no_hello", async () => {
  const { runner, memory } = world();
  const server = connect(runner);
  server.send({ type: "challenge", proof: "0".repeat(64) });
  server.send(start());
  await settle();
  expect(server.got).toEqual([]);
  expect(server.closed?.code).toBe(CLOSE.serverProof);
  expect(memory.spawned).toEqual([]);
});
test("a_frame_before_the_challenge_closes_and_sends_no_hello", async () => {
  const { runner, memory } = world();
  const server = connect(runner);
  server.send(start());
  await settle();
  expect(server.got).toEqual([]);
  expect(server.closed?.code).toBe(CLOSE.protocol);
  expect(memory.spawned).toEqual([]);
});
test("a_right_proof_is_answered_by_hello_with_the_runner_key_and_enabled_agents", async () => {
  const { runner } = world();
  const server = connect(runner);
  await server.handshake();
  expect(server.got).toEqual([
    {
      type: "hello",
      version: "0.3.0",
      live: [],
      agents: { "claude-code": "default", codex: "read-only" },
      key: runnerKey(CONFIG.token),
    },
  ]);
  expect(server.closed).toBeNull();
});
test("hello_leaves_out_codex_in_workspace_write_cloud_without_an_agent_and_local_kinds_without_home", async () => {
  const agents = {
    ...CONFIG.agents,
    codex: { executable: ["/opt/example/codex"], mode: "workspace-write" },
    cloud: { executable: ["/opt/example/claude"], mode: "" },
  };
  const server = connect(world({ config: { ...CONFIG, agents } }).runner);
  await server.handshake();
  expect(server.got[0]).toMatchObject({ agents: { "claude-code": "default" } });
  const homeless = connect(world({ env: { PATH: "/usr/bin" } }).runner);
  await homeless.handshake();
  expect(homeless.got[0]).toMatchObject({ agents: {} });
});
test("each_connect_needs_a_fresh_nonce", () => {
  const { runner } = world();
  const first = runner.nonce();
  const second = runner.nonce();
  expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/u);
  expect(second).not.toBe(first);
  runner.connect({ send: () => true, close: () => {} });
  let closedWith = 0;
  runner.connect({
    send: () => true,
    close: (code) => {
      closedWith = code;
    },
  });
  expect(closedWith).toBe(CLOSE.protocol);
});
test("a_proof_over_another_nonce_closes", async () => {
  const server = connect(world().runner);
  server.send({ type: "challenge", proof: proof(serverKey(CONFIG.token), "another nonce") });
  await settle();
  expect(server.got).toEqual([]);
  expect(server.closed?.code).toBe(CLOSE.serverProof);
});
test("a_start_before_welcome_closes", async () => {
  const { runner, memory } = world();
  const server = connect(runner);
  server.challenge();
  server.send(start());
  await settle();
  expect(server.got.map((m) => m.type)).toEqual(["hello"]);
  expect(server.closed?.code).toBe(CLOSE.protocol);
  expect(memory.spawned).toEqual([]);
});
test("a_welcome_for_another_machine_closes", async () => {
  const server = connect(world().runner);
  server.challenge();
  server.send({ type: "welcome", machine: "m-xyz567", live: [] });
  await settle();
  expect(server.closed?.code).toBe(CLOSE.protocol);
});
test("a_newer_link_closes_the_older_one", async () => {
  const { runner } = world();
  const first = connect(runner);
  await first.handshake();
  const second = connect(runner);
  await second.handshake();
  expect(first.closed?.code).toBe(CLOSE.replaced);
  expect(second.closed).toBeNull();
});
test("a_start_runs_the_agent_with_the_fixed_arguments_and_the_token_only_in_its_environment", async () => {
  const { runner, memory } = world();
  const server = connect(runner);
  await server.handshake();
  server.send(start());
  await settle();
  expect(server.got.slice(1)).toEqual([
    { type: "started", session: "r-aaaaaa", mode: "default", cloud: null },
  ]);
  const [spawned] = memory.spawned;
  expect(spawned?.cwd).toBe("/srv/one");
  expect(spawned?.argv).toEqual([
    "/opt/example/claude",
    "-p",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--verbose",
    "--permission-mode",
    "default",
    "--strict-mcp-config",
    "--disallowedTools",
    ...deniedTools("/home/example/.config/lodge", "/home/example/.claude"),
  ]);
  expect(spawned?.env["LODGE_TOKEN"]).toBe(SESSION_TOKEN);
  expect(spawned?.env["LODGE_SESSION"]).toBe("r-aaaaaa");
  expect(spawned?.argv.some((a) => a.includes(SESSION_TOKEN) || a.includes(BRIEF))).toBe(false);
  expect(memory.children[0]?.written).toEqual([
    userMessage(`${lodgeLine("r-aaaaaa", "k-bbbbbb", "start")}\n${BRIEF}`),
  ]);
});
test("ping_is_answered_by_pong", async () => {
  const { runner } = world();
  const server = connect(runner);
  await server.handshake();
  server.send({ type: "ping" });
  expect(server.got.at(-1)).toEqual({ type: "pong" });
});
test("a_link_silent_for_ninety_seconds_is_closed", async () => {
  const { runner, timers } = world();
  const server = connect(runner);
  await server.handshake();
  timers.advance(60_000);
  server.send({ type: "ping" });
  timers.advance(60_000);
  expect(server.closed).toBeNull();
  timers.advance(30_000);
  expect(server.closed?.code).toBe(CLOSE.silent);
});
test("sessions_outlive_a_dropped_link_and_the_next_hello_lists_them", async () => {
  const { runner, memory } = world();
  const server = connect(runner);
  await server.handshake();
  server.send(start());
  await settle();
  server.drop();
  const next = connect(runner);
  await next.handshake(["r-aaaaaa"]);
  expect(next.got[0]).toMatchObject({ type: "hello", live: ["r-aaaaaa"] });
  expect(memory.children[0]?.stopped).toBe(false);
});
test("a_start_whose_link_closes_while_its_folder_is_checked_starts_nothing", async () => {
  let release = (): void => {};
  const { runner, memory, logged } = world({
    folders: () =>
      new Promise((resolve) => {
        release = () => resolve({ server: CONFIG.server, project: "work" });
      }),
  });
  const server = connect(runner);
  await server.handshake();
  server.send(start());
  await settle();
  await connect(runner).handshake();
  release();
  await settle();
  expect(memory.spawned).toEqual([]);
  expect(logged.some((line) => line.startsWith("start r-aaaaaa dropped"))).toBe(true);
});
test("the_spawner_main_builds_refuses_a_missing_folder_before_spawning", () => {
  const spawn = spyOn(Bun, "spawn");
  try {
    const spawner = bunSpawner(new FakeTimers(), () => {}, { isFolder });
    expect(() => spawner.pipe(["/opt/example/claude"], "/nonexistent/lodge-folder", ENV)).toThrow(
      "the session's folder does not exist or is not a folder",
    );
    expect(spawn).not.toHaveBeenCalled();
  } finally {
    spawn.mockRestore();
  }
});
