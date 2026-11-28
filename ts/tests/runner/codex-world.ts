import { type AgentSession, LOCAL_AGENTS, type LocalStart, lodgeLine } from "#runner";
import { MemoryChild, recordingSpawner } from "./memory-child.ts";

export const TOKEN = "lodge_c4d8f2h6j1k5m9n3p7q0r4s8t2v6w0";
export const BRIEF = "A synthetic brief about the gadget index, written for the fake Codex.";
export const PROMPT = `${lodgeLine("r-cccccc", "k-cccccc", "start")}\n${BRIEF}`;
export const THREAD = "0199a213-81c0-7800-8aa1-bbab2a035a53";
export const START: LocalStart = {
  executable: ["/opt/example/codex"],
  folder: "/srv/example/work",
  prompt: PROMPT,
  session: "r-cccccc",
  token: TOKEN,
  mode: "read-only",
  configFolder: "/srv/example/config/lodge",
  claudeFolder: "/srv/example/home/.claude",
};
const RUNNER_ENV = { PATH: "/usr/bin", LODGE_TOKEN: "the runner's own" };
export const FIRST = ["exec", "--json", "--sandbox", "read-only", "-"];
export const LATER = ["exec", "resume", THREAD, "--json", "--sandbox", "read-only", "-"];
let open: AgentSession[] = [];
export async function stopOpen(): Promise<void> {
  for (const session of open) await session.stop();
  open = [];
}
export function opened(session: AgentSession): AgentSession {
  open.push(session);
  return session;
}

export function started(text: string = THREAD): string {
  return JSON.stringify({ type: "thread.started", thread_id: text });
}
export function message(text: string): string {
  return JSON.stringify({
    type: "item.completed",
    item: { id: "item_0", type: "agent_message", text },
  });
}
export const COMPLETED = JSON.stringify({ type: "turn.completed", usage: { input_tokens: 1 } });
// One whole turn as Codex prints it, then the process's exit.
export function turn(
  child: MemoryChild,
  reply: string,
  code: number | null = 0,
  thread = THREAD,
): void {
  child.emit(started(thread));
  child.emit(JSON.stringify({ type: "turn.started" }));
  child.emit(message(reply));
  child.emit(COMPLETED);
  child.exit(code);
}
export function inMemory(
  count = 3,
  first: readonly MemoryChild[] = [],
): {
  children: MemoryChild[];
  spawned: ReturnType<typeof recordingSpawner>["spawned"];
  session: AgentSession;
} {
  const children = [...first, ...Array.from({ length: count }, () => new MemoryChild())];
  const { spawner, spawned } = recordingSpawner(...children);
  const session = LOCAL_AGENTS.codex(spawner, START, RUNNER_ENV);
  opened(session);
  return { children, spawned, session };
}
export async function take(session: AgentSession, count: number): Promise<string[]> {
  const seen: string[] = [];
  for await (const reply of session.replies()) {
    seen.push(reply);
    if (seen.length === count) break;
  }
  return seen;
}
export async function settled(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}
