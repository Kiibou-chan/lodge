import { join } from "node:path";
import type { CloudCall, Spawner } from "#runner";
import type { agentWorld } from "./agent-world.ts";
import { FakeTimers } from "./fake-timers.ts";
import { MemoryChild, type Spawned } from "./memory-child.ts";

export const VIEW =
  "\u001b[1mView:\u001b[22m \u001b[4mhttps://claude.ai/code/session_01Chunked?x=1\u001b[24m\r\n";
export const PROMPT = "lodge: session r-aaaaaa on task k-bbbbbb; a synthetic prompt.";

// A cloud call on a memory child, its folder `name` inside the world's temporary folder.
export function memoryWorld(
  world: ReturnType<typeof agentWorld>,
  name = "follow-up",
): {
  call: CloudCall;
  timers: FakeTimers;
  spawned: (Spawned & { how: "pipe" | "terminal" })[];
  child: MemoryChild;
  abort(): void;
} {
  const timers = new FakeTimers();
  const child = new MemoryChild();
  const spawned: (Spawned & { how: "pipe" | "terminal" })[] = [];
  const spawner: Spawner = {
    pipe(argv, cwd, env) {
      spawned.push({ argv, cwd, env, how: "pipe" });
      return child;
    },
    terminal(argv, cwd, env) {
      spawned.push({ argv, cwd, env, how: "terminal" });
      return child;
    },
  };
  const controller = new AbortController();
  const call: CloudCall = {
    spawner,
    timers,
    signal: controller.signal,
    folder: join(world.folder(), name),
    executable: ["/opt/example/claude"],
    env: { HOME: "/home/example" },
  };
  return { call, timers, spawned, child, abort: () => controller.abort() };
}
export async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise<void>((resolve) => setImmediate(resolve));
}
