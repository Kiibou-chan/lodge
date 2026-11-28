import { expect, test } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import { CLOSE, type FromRunner, REASON_LIMIT } from "#core";
import { type AgentSession, LOCAL_AGENTS, type Spawner } from "#runner";
import {
  BRIEF,
  CONFIG,
  connect,
  ENV,
  memorySpawner,
  settle,
  start,
  world,
} from "./daemon-world.ts";
import type { MemoryChild } from "./memory-child.ts";

async function running(changes: Parameters<typeof world>[0] = {}) {
  const w = world(changes);
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  await settle();
  return { ...w, server, child: w.memory.children[0] as MemoryChild };
}
const exits = (got: readonly FromRunner[]): FromRunner[] => got.filter((m) => m.type === "exited");

test("exited_is_sent_one_second_after_exit_when_standard_output_stays_open", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  await settle();
  const child = w.memory.children[0] as MemoryChild;
  child.linger = true;
  child.exit(0);
  await settle();
  w.timers.advance(999);
  await settle();
  expect(exits(server.got)).toEqual([]);
  w.timers.advance(1);
  await settle();
  expect(exits(server.got)).toEqual([
    { type: "exited", session: "r-aaaaaa", code: 0, reason: null },
  ]);
});
test("a_say_after_the_session_exited_is_neither_written_nor_relayed", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  await settle();
  const child = w.memory.children[0] as MemoryChild;
  child.linger = true;
  child.exit(0);
  await settle();
  server.send({ type: "say", session: "r-aaaaaa", upTo: 1, text: "Too late.", cloud: null });
  await settle();
  expect(child.late).toEqual([]);
  expect(server.got.filter((m) => m.type === "relayed")).toEqual([]);
});
test("a_session_whose_started_cannot_be_sent_is_stopped", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  server.cut();
  await settle();
  expect(w.memory.children.map((c) => c.stopped)).toEqual([true]);
});
test("a_cloud_session_whose_started_cannot_be_sent_is_logged", async () => {
  const config = {
    ...CONFIG,
    agents: { ...CONFIG.agents, cloud: { executable: ["/opt/example/claude"], mode: "" } },
  };
  const cloud = {
    start: async () => ({ kind: "started", cloud: "session_abc" }) as const,
    followUp: async () => true,
  };
  const w = world({ config, cloud });
  const server = connect(w.runner);
  await server.handshake();
  server.send(start({ agent: "cloud", token: null, mode: "" }));
  server.cut();
  await settle();
  expect(w.logged).toContain("cloud session r-aaaaaa started, server not told");
});
function failing(part: "say" | "stop" | "exited"): typeof LOCAL_AGENTS {
  const session = (): AgentSession => {
    let end: (code: number | null) => void = () => {};
    const exited = new Promise<number | null>((resolve, reject) => {
      end = part === "exited" ? () => reject(new Error("gone")) : resolve;
    });
    return {
      say: async () => (part === "say" ? Promise.reject(new TypeError("no")) : undefined),
      replies: async function* () {},
      exited,
      reason: async () => null,
      stop: async () => {
        end(null);
        if (part === "stop") throw new RangeError("no");
      },
    };
  };
  return { ...LOCAL_AGENTS, "claude-code": () => session() };
}
test.each(["say", "stop", "exited"] as const)(
  "an_agent_whose_%s_rejects_ends_its_session_and_the_daemon_lives",
  async (part) => {
    const { server, logged } = await running({ local: failing(part) });
    server.send({ type: "say", session: "r-aaaaaa", upTo: 1, text: "Hi.", cloud: null });
    await settle();
    server.send({ type: "stop", session: "r-aaaaaa" });
    await settle();
    expect(exits(server.got)).toEqual([
      { type: "exited", session: "r-aaaaaa", code: null, reason: null },
    ]);
    expect(logged.some((line) => line.includes("failed"))).toBe(true);
    server.send({ type: "ping" });
    expect(server.got.at(-1)).toEqual({ type: "pong" });
  },
);
test("a_reason_over_the_protocols_limit_is_cut_to_it_in_exited", async () => {
  const long: AgentSession = {
    say: async () => {},
    replies: async function* () {},
    exited: Promise.resolve(1),
    reason: async () => ({ by: "agent", text: "x".repeat(REASON_LIMIT + 5) }),
    stop: async () => {},
  };
  const { server } = await running({ local: { ...LOCAL_AGENTS, "claude-code": () => long } });
  await settle();
  const reason = { by: "agent" as const, text: "x".repeat(REASON_LIMIT) };
  expect(exits(server.got)).toEqual([{ type: "exited", session: "r-aaaaaa", code: 1, reason }]);
});
test("a_newer_link_that_fails_its_proof_leaves_the_proven_one_and_ready_follows_welcome", async () => {
  const w = world();
  let ready = 0;
  const first = connect(w.runner, () => ready++);
  await first.handshake();
  expect(ready).toBe(1);
  const second = connect(w.runner, () => ready++);
  second.send({ type: "challenge", proof: "0".repeat(64) });
  await settle();
  expect(second.closed?.code).toBe(CLOSE.serverProof);
  expect(first.closed).toBeNull();
  first.send({ type: "ping" });
  expect(first.got.at(-1)).toEqual({ type: "pong" });
  expect(ready).toBe(1);
  const third = connect(w.runner, () => ready++);
  third.challenge();
  await settle();
  expect(first.closed).toBeNull();
  third.send({ type: "welcome", machine: CONFIG.machine, live: [] });
  expect(first.closed?.code).toBe(CLOSE.replaced);
  expect(ready).toBe(2);
});
test("hello_leaves_out_claude_code_when_home_holds_a_character_no_rule_carries", async () => {
  const w = world({ env: { ...ENV, HOME: "/home/ex ample" } });
  const server = connect(w.runner);
  await server.handshake();
  expect(server.got[0]).toMatchObject({ agents: { codex: "read-only" } });
  expect(Object.keys((server.got[0] as { agents: object }).agents)).toEqual(["codex"]);
  expect(w.logged.some((line) => line.startsWith("claude-code off: "))).toBe(true);
});
test("an_error_whose_text_holds_the_token_leaves_no_token_in_the_log", async () => {
  const spawner: Spawner = {
    pipe: (_argv, _cwd, env) => {
      throw new Error(`spawn with ${JSON.stringify(env)}`);
    },
    terminal: () => {
      throw new Error("no terminal");
    },
  };
  const { logged, server } = await running({ spawner });
  expect(server.got.at(-1)).toEqual({ type: "refused", session: "r-aaaaaa", reason: "agent-off" });
  const token = start().token as string;
  expect(logged.filter((line) => line.includes(token) || line.includes(BRIEF))).toEqual([]);
});
// The texts of the strings some object, closure, or array of a V8-format heap snapshot refers to.
// A string with no such edge is held only as a root, as the collector's conservative stack scan
// keeps a few, and its string table also keeps names no node refers to.
function heldStrings(raw: unknown): string[] {
  const { snapshot, nodes, edges, strings } = JSON.parse(String(raw)) as {
    snapshot: { meta: { node_fields: string[]; node_types: [string[]]; edge_fields: string[] } };
    nodes: number[];
    edges: number[];
    strings: string[];
  };
  const { node_fields: fields, edge_fields: edgeFields } = snapshot.meta;
  const width = fields.length;
  const type = fields.indexOf("type");
  const name = fields.indexOf("name");
  const edgeCount = fields.indexOf("edge_count");
  const to = edgeFields.indexOf("to_node");
  const string = snapshot.meta.node_types[0].indexOf("string");
  const held: string[] = [];
  let edge = 0;
  for (let i = 0; i < nodes.length; i += width)
    for (let k = 0; k < (nodes[i + edgeCount] as number); k++, edge += edgeFields.length) {
      const target = edges[edge + to] as number;
      if (nodes[target + type] === string)
        held.push(strings[nodes[target + name] as number] as string);
    }
  return held;
}
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
// Sends a start with a fresh token and keeps only the token's hash.
function startWithFreshToken(send: (text: string) => void): string {
  const token = `lodge_${randomBytes(24).toString("hex")}`;
  send(JSON.stringify({ ...start(), token }));
  return sha256(token);
}
test("no_session_token_is_reachable_once_the_session_started", async () => {
  const hashes: string[] = [];
  const memory = memorySpawner();
  const spawner: Spawner = {
    pipe: (argv, cwd, env) => {
      hashes.push(sha256(env["LODGE_TOKEN"] ?? ""));
      return memory.spawner.pipe(argv, cwd, {});
    },
    terminal: memory.spawner.terminal,
  };
  const w = world({ spawner });
  const server = connect(w.runner);
  await server.handshake();
  const hash = startWithFreshToken((text) => server.sendText(text));
  await settle();
  expect(hashes).toEqual([hash]);
  expect(server.got.at(-1)).toMatchObject({ type: "started" });
  const before = performance.now();
  // Lets the frames of the start finish first, since the collector also scans the stack.
  await settle();
  Bun.gc(true);
  const snapshot = heldStrings(Bun.generateHeapSnapshot("v8"));
  const took = performance.now() - before;
  console.log(`heap snapshot: ${Math.round(took)} ms, ${snapshot.length} strings held`);
  expect(snapshot.length).toBeGreaterThan(1000);
  const found = snapshot.filter((text) => /^lodge_[0-9a-f]{48}$/.test(text)).map(sha256);
  expect(found.includes(hash)).toBe(false);
});
