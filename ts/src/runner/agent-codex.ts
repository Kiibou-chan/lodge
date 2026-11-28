import { isObject } from "./config.ts";
import { failureText, type LocalAgent, Refused, sessionEnv } from "./local-agent.ts";
import { Queue } from "./queue.ts";
import type { Child } from "./spawn.ts";
import { jsonObject } from "./stream-json.ts";

export const CODEX_THREAD = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
// Each mode the runner passes, with its fixed arguments; workspace-write waits for K4 (plan call 15).
const SANDBOXES: ReadonlyMap<string, readonly string[]> = new Map([
  ["read-only", ["--sandbox", "read-only"]],
]);

// Whether the runner starts Codex in this mode; the daemon asks it before offering Codex.
export function codexRuns(mode: string): boolean {
  return SANDBOXES.has(mode);
}
export function codexArgs(mode: string, thread: string | null): readonly string[] {
  const sandbox = SANDBOXES.get(mode);
  if (sandbox === undefined) throw new Refused("mode-off");
  if (thread === null) return ["exec", "--json", ...sandbox, "-"];
  if (!CODEX_THREAD.test(thread)) throw new Refused("malformed");
  return ["exec", "resume", thread, "--json", ...sandbox, "-"];
}
type CodexEvent =
  | { readonly kind: "thread"; readonly id: string }
  | { readonly kind: "message"; readonly text: string }
  | { readonly kind: "completed" }
  | { readonly kind: "other" };
const OTHER: CodexEvent = { kind: "other" };

// The planner's expectation of `codex exec --json`, held here as the one place K4 corrects.
function codexEvent(line: string): CodexEvent {
  const event = jsonObject(line);
  if (event === null) return OTHER;
  const type = event["type"];
  if (type === "turn.completed") return { kind: "completed" };
  if (type === "thread.started") {
    const id = event["thread_id"];
    return typeof id === "string" ? { kind: "thread", id } : OTHER;
  }
  if (type !== "item.completed") return OTHER;
  const item = event["item"];
  if (!isObject(item) || item["type"] !== "agent_message") return OTHER;
  const text = item["text"];
  return typeof text === "string" ? { kind: "message", text } : OTHER;
}
// Each turn is one process: the text on standard input, the thread of the first turn resumed after.
export const codexAgent: LocalAgent = (spawner, start, env) => {
  const childEnv = sessionEnv(env, start.session, start.token);
  const replies = new Queue<string>();
  const waiting: string[] = [];
  let thread: string | null = null;
  let child: Child | null = null;
  let busy = true;
  let stopping = false;
  let settle: (code: number | null) => void = () => {};
  const exited = new Promise<number | null>((resolve) => {
    settle = resolve;
  });
  let ended = false;
  let why: string | null = null;
  const end = (code: number | null, reason: string | null = null): void => {
    stopping = true;
    waiting.length = 0;
    if (ended) return;
    ended = true;
    why = reason;
    replies.end();
    settle(code);
  };
  const run = (text: string): Child => {
    const argv = [...start.executable, ...codexArgs(start.mode, thread)];
    const spawned = spawner.pipe(argv, start.folder, childEnv);
    spawned.write(text);
    spawned.endInput();
    return spawned;
  };
  const follow = async (current: Child): Promise<void> => {
    child = current;
    let completed = false;
    let last = "";
    for await (const line of current.lines()) {
      const event = codexEvent(line);
      if (event.kind === "message") last = event.text;
      else if (event.kind === "completed" && !completed) {
        completed = true;
        replies.push(last);
      } else if (event.kind === "thread" && thread === null) {
        if (!CODEX_THREAD.test(event.id)) {
          await current.stop();
          return end(null, "Codex printed a malformed thread ID");
        }
        thread = event.id;
      }
    }
    const code = await current.exited;
    child = null;
    if (stopping) return;
    if (completed && code === 0) {
      if (thread === null) return end(null, "Codex printed no thread ID");
      return next();
    }
    const reason = failureText(await current.errors(), start.token);
    end(code === 0 ? null : code, reason);
  };
  const broke = async (): Promise<void> => {
    const current = child;
    if (current) await current.stop().catch(() => {});
    end(null, "Codex's output could not be read");
  };
  const next = (): void => {
    const text = waiting.shift();
    if (text === undefined) {
      busy = false;
      return;
    }
    try {
      void follow(run(text)).catch(broke);
    } catch {
      end(null, "a later turn could not be started");
    }
  };
  void follow(run(start.prompt)).catch(broke);
  return {
    async say(text) {
      if (stopping) return;
      waiting.push(text);
      if (!busy) {
        busy = true;
        next();
      }
    },
    replies: () => replies.read(),
    exited,
    async reason() {
      await exited;
      return why;
    },
    async stop() {
      stopping = true;
      waiting.length = 0;
      const current = child;
      if (current) await current.stop();
      end(null);
    },
  };
};
