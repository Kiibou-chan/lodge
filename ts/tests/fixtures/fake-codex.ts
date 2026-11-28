// Stands in for the codex executable in tests, run as [process.execPath, this file].
// One process per turn, as `codex exec --json`; each turn appends its record to FAKE_AGENT_RECORD.
// It refuses what codex-cli 0.172.0 refuses, in its words: `--sandbox` after `resume`, and a folder
// outside a git repository. Beyond that it is stricter: it takes only the runner's two lists.
// Never mix `process.stdout` and `Bun.stdout` in one fake: mixed, a write stalls at 64 KiB;
// `process.stdout.write` with a callback alone is safe.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

interface Script {
  readonly replies?: readonly string[];
  readonly thread?: string;
  // The turn fails as a real one does: its cause on standard output only.
  readonly fail?: string;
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
function refuse(text: string, code: number): Promise<never> {
  return new Promise((_, reject) =>
    process.stderr.write(`${text}\n`, (error) => {
      if (error) reject(error);
      process.exit(code);
    }),
  );
}
function inRepository(folder: string): boolean {
  for (let at = folder; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return true;
    if (dirname(at) === at) return false;
  }
}
const resume = args.indexOf("resume");
const options = args.slice(1, resume < 0 ? -1 : resume);
for (const late of resume < 0 ? [] : args.slice(resume + 1))
  if (late === "--sandbox" || late === "-s")
    await refuse(
      `error: unexpected argument '${late}' found\n  tip: to pass '${late}' as a value, use '-- ${late}'\nUsage: codex exec resume --json <SESSION_ID> [PROMPT]`,
      2,
    );
if (
  args[0] !== "exec" ||
  args.at(-1) !== "-" ||
  !options.includes("--json") ||
  options[options.indexOf("--sandbox") + 1] !== "read-only" ||
  (resume >= 0 && args.length !== resume + 3)
)
  await refuse("error: the fake Codex takes only the runner's two argument lists", 2);
if (!inRepository(process.cwd()))
  await refuse("Not inside a trusted directory and --skip-git-repo-check was not specified.", 1);
const reply = script.replies?.[turns.length - 1] ?? `reply ${turns.length}`;
await out({ type: "thread.started", thread_id: script.thread ?? THREAD });
await out({ type: "turn.started" });
await out({
  type: "item.completed",
  item: { id: "item_0", type: "agent_message", text: "On it." },
});
if (script.fail !== undefined) {
  await out({ type: "error", message: script.fail });
  await out({ type: "turn.failed", error: { message: script.fail } });
  process.exit(1);
}
await out({ type: "item.completed", item: { id: "item_1", type: "agent_message", text: reply } });
await out({ type: "turn.completed", usage: { input_tokens: 1, output_tokens: 1 } });
process.exit(0);
