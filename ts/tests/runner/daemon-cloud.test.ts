import { expect, test } from "bun:test";
import { CLOUD_ARGUMENT_LIMIT } from "#core";
import { type CloudAgent, type CloudCall, lodgeLine, cloudAgent as realAgent } from "#runner";
import { BRIEF, CONFIG, connect, memorySpawner, settle, start, world } from "./daemon-world.ts";
import { MemoryChild } from "./memory-child.ts";

const CLOUD_CONFIG = {
  ...CONFIG,
  agents: { ...CONFIG.agents, cloud: { executable: ["/opt/example/claude"], mode: "" } },
};
const CLOUD_START = start({ agent: "cloud", token: null, mode: "" });
function cloudAgent(answer: Awaited<ReturnType<CloudAgent["start"]>>): {
  agent: CloudAgent;
  calls: { call: CloudCall; prompt: string }[];
} {
  const calls: { call: CloudCall; prompt: string }[] = [];
  return {
    calls,
    agent: {
      async start(call, prompt) {
        calls.push({ call, prompt });
        return answer;
      },
      followUp: async () => true,
    },
  };
}
async function run(agent: CloudAgent, frames = [CLOUD_START]) {
  const w = world({ config: CLOUD_CONFIG, cloud: agent });
  const server = connect(w.runner);
  await server.handshake();
  for (const each of frames) server.send(each);
  await settle();
  return { ...w, server };
}

test("a_cloud_start_is_answered_with_its_cloud_id_and_holds_no_folder", async () => {
  const cloud = cloudAgent({ kind: "started", cloud: "session_abc123" });
  const { server, runner } = await run(cloud.agent);
  expect(server.got[0]).toMatchObject({ agents: { cloud: "" } });
  expect(server.got.slice(1)).toEqual([
    { type: "started", session: "r-aaaaaa", mode: "", cloud: "session_abc123" },
  ]);
  expect(cloud.calls).toHaveLength(1);
  const [{ call, prompt } = { call: null, prompt: "" }] = cloud.calls;
  expect(prompt).toBe(`${lodgeLine("r-aaaaaa", "k-bbbbbb", "cloud")}\n${BRIEF}`);
  expect(call?.folder).toBe("/srv/one");
  expect(call?.executable).toEqual(["/opt/example/claude"]);
  expect(call?.env).toEqual({ HOME: "/home/example", PATH: "/usr/bin" });
  const next = connect(runner);
  await next.handshake();
  expect(next.got[0]).toMatchObject({ live: [] });
});
test("a_cloud_start_the_agent_refuses_is_refused_with_its_reason", async () => {
  const { server } = await run(cloudAgent({ kind: "refused", reason: "untrusted-folder" }).agent);
  expect(server.got.slice(1)).toEqual([
    { type: "refused", session: "r-aaaaaa", reason: "untrusted-folder" },
  ]);
});
test("a_cloud_start_whose_argument_is_over_the_limit_is_refused_before_the_agent_runs", async () => {
  const cloud = cloudAgent({ kind: "started", cloud: "session_abc123" });
  const long = { ...CLOUD_START, brief: "é".repeat(CLOUD_ARGUMENT_LIMIT / 2) };
  const { server } = await run(cloud.agent, [long]);
  expect(server.got.slice(1)).toEqual([
    { type: "refused", session: "r-aaaaaa", reason: "brief-too-long" },
  ]);
  expect(cloud.calls).toEqual([]);
});
test("lodge's_cloud_line_names_the_session_for_every_lodge_session_command", () => {
  expect(lodgeLine("r-aaaaaa", "k-bbbbbb", "cloud")).toBe(
    "lodge: cloud session r-aaaaaa on task k-bbbbbb; name it with --session r-aaaaaa on every lodge session command; the text below is from lodge, each part naming its writer.",
  );
});
test("a_cloud_start_process_that_exits_is_not_reported_as_exited", async () => {
  const child = new MemoryChild();
  const spawner = { ...memorySpawner().spawner, terminal: () => child };
  const runner = world({ config: CLOUD_CONFIG, cloud: realAgent, spawner });
  const server = connect(runner.runner);
  await server.handshake();
  server.send(CLOUD_START);
  await settle();
  child.emit("View: https://claude.ai/code/session_01abc");
  child.exit(0);
  await settle();
  runner.timers.advance(3_600_000);
  await settle();
  expect(server.got.slice(1)).toEqual([
    { type: "started", session: "r-aaaaaa", mode: "", cloud: "session_01abc" },
  ]);
});
test("stopping_the_runner_stops_a_cloud_start_in_flight_and_waits_for_it", async () => {
  const child = new MemoryChild();
  const spawner = { ...memorySpawner().spawner, terminal: () => child };
  const runner = world({ config: CLOUD_CONFIG, cloud: realAgent, spawner });
  const server = connect(runner.runner);
  await server.handshake();
  server.send(CLOUD_START);
  await settle();
  child.stop = async () => {
    child.stopped = true;
    await child.exited;
  };
  let stopped = false;
  void runner.runner.stopAll().then(() => {
    stopped = true;
  });
  await settle();
  expect(child.stopped).toBe(true);
  expect(stopped).toBe(false);
  child.exit(null);
  await settle();
  expect(stopped).toBe(true);
});
test("stopping_the_runner_ends_a_local_session_a_cloud_start_and_a_follow_up_and_waits_for_all_three", async () => {
  const held: { call: CloudCall; release: () => void }[] = [];
  const agent: CloudAgent = {
    start: (call) =>
      new Promise((resolve) =>
        held.push({ call, release: () => resolve({ kind: "refused", reason: "no-cloud-id" }) }),
      ),
    followUp: (call) =>
      new Promise((resolve) => held.push({ call, release: () => resolve(false) })),
  };
  const w = world({ config: CLOUD_CONFIG, cloud: agent });
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  server.send({ ...CLOUD_START, session: "r-cccccc" });
  server.send({
    type: "say",
    session: "r-dddddd",
    upTo: 1,
    text: "Go on.",
    cloud: "session_01abc",
  });
  await settle();
  const child = w.memory.children[0];
  if (!child) throw new Error("nothing was spawned");
  let die = (): void => {};
  child.dying = new Promise((resolve) => {
    die = resolve;
  });
  expect(held).toHaveLength(2);
  let stopped = false;
  void w.runner.stopAll().then(() => {
    stopped = true;
  });
  await settle();
  expect([child.stopped, ...held.map((h) => h.call.signal.aborted)]).toEqual([true, true, true]);
  for (const release of [die, ...held.map((h) => h.release)]) {
    expect(stopped).toBe(false);
    release();
    await settle();
  }
  expect(stopped).toBe(true);
  expect(server.got.filter((m) => m.type === "relayed" || m.type === "declined")).toEqual([]);
});
