import { expect, test } from "bun:test";
import { CLOUD_ARGUMENT_LIMIT } from "#core";
import { type CloudAgent, lodgeLine } from "#runner";
import { BRIEF, CONFIG, connect, settle, start, world } from "./daemon-world.ts";

const CLOUD_CONFIG = {
  ...CONFIG,
  agents: { ...CONFIG.agents, cloud: { executable: ["/opt/example/claude"], mode: "" } },
};
const CLOUD_START = start({ agent: "cloud", token: null, mode: "" });
function cloudAgent(answer: Awaited<ReturnType<CloudAgent["start"]>>): {
  agent: CloudAgent;
  calls: { folder: string; executable: readonly string[]; prompt: string }[];
} {
  const calls: { folder: string; executable: readonly string[]; prompt: string }[] = [];
  return {
    calls,
    agent: {
      async start(_spawner, folder, executable, prompt) {
        calls.push({ folder, executable, prompt });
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
  expect(cloud.calls).toEqual([
    {
      folder: "/srv/one",
      executable: ["/opt/example/claude"],
      prompt: `${lodgeLine("r-aaaaaa", "k-bbbbbb", "start")}\n${BRIEF}`,
    },
  ]);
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
test("a_say_for_a_cloud_session_is_dropped_by_this_runner", async () => {
  const { server, logged } = await run(
    cloudAgent({ kind: "started", cloud: "session_abc123" }).agent,
  );
  server.send({
    type: "say",
    session: "r-aaaaaa",
    upTo: 2,
    text: "A follow-up.",
    cloud: "session_abc123",
  });
  await settle();
  expect(server.got.slice(2)).toEqual([]);
  expect(logged).toContain("say for r-aaaaaa dropped: no cloud follow-ups here");
});
