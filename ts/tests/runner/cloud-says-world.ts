import type { ToRunner } from "#core";
import type { CloudAgent, CloudCall, RunnerConfig } from "#runner";
import { CONFIG, connect, world } from "./daemon-world.ts";

export const CLOUD_CONFIG: RunnerConfig = {
  ...CONFIG,
  agents: { ...CONFIG.agents, cloud: { executable: ["/opt/example/claude"], mode: "" } },
};
export const CLOUD = "session_01abc";
// The back-off before a failed follow-up's one retry.
export const RETRY_AFTER = 10_000;
export type FollowUp = { call: CloudCall; cloud: string; text: string; answer(ok: boolean): void };

function follower(): { agent: CloudAgent; calls: FollowUp[] } {
  const calls: FollowUp[] = [];
  return {
    calls,
    agent: {
      start: async () => ({ kind: "started", cloud: CLOUD }),
      followUp: (call, cloud, text) =>
        new Promise<boolean>((resolve) => calls.push({ call, cloud, text, answer: resolve })),
    },
  };
}
export function say(upTo: number, text = `Message ${upTo}.`, session = "r-aaaaaa"): ToRunner {
  return { type: "say", session, upTo, text, cloud: CLOUD };
}
export async function run(config: RunnerConfig = CLOUD_CONFIG) {
  const cloud = follower();
  const w = world({ config, cloud: cloud.agent });
  const server = connect(w.runner);
  await server.handshake();
  return { ...w, server, calls: cloud.calls };
}
export const answers = (got: readonly unknown[]) => got.slice(1);
