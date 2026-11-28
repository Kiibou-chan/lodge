import { parseThread } from "#core";
import { LAPTOP, result, runnerWorld } from "./runner-world.ts";

// The cloud ID the runner world's fake runner answers for every cloud start.
export const CLOUD = "session_01abc";
// A runner world whose laptop is ada's, connected with Claude Code and cloud, and calls made with
// the project token, as a cloud session's environment makes them.
export async function cloudWorld() {
  const w = await runnerWorld();
  await w.register(LAPTOP, "ada");
  await w.connect();
  async function launched(agent: string) {
    const { session } = await result<{ session: string }>(w.launch(agent));
    const placement = await w.runners.placements.ofSession("work", session);
    if (placement === null) throw new Error("not placed");
    return { session, thread: placement.thread };
  }
  const token = (operation: string, body: Record<string, unknown>, secret?: string) =>
    w.fetch(w.request(operation, { project: "work", ...body }, secret ?? w.issued.secret));
  async function messages(thread: string) {
    const store = w.options.projects.storeFor("work", { kind: "person", name: "ada" });
    const row = (await store.workThreads()).find((r) => r.id === thread);
    const [tree] = await store.trees();
    const parsed = parseThread("thread", row?.text ?? "", tree?.people ?? new Set(), "work items");
    return parsed.kind === "thread" ? parsed.messages.map((m) => [m.by, m.text]) : [];
  }
  const says = () => w.received.filter((m) => m.type === "say");
  return { ...w, launched, token, messages, says };
}
