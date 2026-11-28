// Stands in for the codex executable in tests, run as [process.execPath, this file].
// One process per turn, as `codex exec --json`; each turn appends its record to FAKE_AGENT_RECORD.
// Never mix `process.stdout` and `Bun.stdout` in one fake: mixed, a write stalls at 64 KiB;
// `process.stdout.write` with a callback alone is safe.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

interface Script {
  readonly replies?: readonly string[];
  readonly thread?: string;
}
const THREAD = "0199a213-81c0-7800-8aa1-bbab2a035a53";
const env = process.env;
const args = process.argv.slice(2);
const script = JSON.parse(env["FAKE_AGENT_SCRIPT"] ?? "{}") as Script;
const expected = env["FAKE_AGENT_TOKEN"];
const path = env["FAKE_AGENT_RECORD"];
const turns = path && existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as unknown[]) : [];
const input = await new Response(Bun.stdin.stream()).text();
turns.push({
  argv: args,
  env: Object.keys(env).sort(),
  token: expected !== undefined && env["LODGE_TOKEN"] === expected,
  session: env["LODGE_SESSION"] ?? null,
  pid: process.pid,
  input,
});
if (path) writeFileSync(path, JSON.stringify(turns));
function out(event: object): Promise<void> {
  return new Promise((resolve, reject) =>
    process.stdout.write(`${JSON.stringify(event)}\n`, (error) =>
      error ? reject(error) : resolve(),
    ),
  );
}
if (args[0] !== "exec" || args.at(-1) !== "-") process.exit(2);
const reply = script.replies?.[turns.length - 1] ?? `reply ${turns.length}`;
await out({ type: "thread.started", thread_id: script.thread ?? THREAD });
await out({ type: "turn.started" });
await out({ type: "item.completed", item: { id: "item_0", type: "agent_message", text: reply } });
await out({ type: "turn.completed", usage: { input_tokens: 1, output_tokens: 1 } });
process.exit(0);
