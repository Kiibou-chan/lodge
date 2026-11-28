// Stands in for the claude executable in tests, run as [process.execPath, this file].
// Never mix `process.stdout` and `Bun.stdout` in one fake: mixed, a write stalls at 64 KiB;
// `process.stdout.write` with a callback alone is safe.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

interface Script {
  readonly replies?: readonly string[];
  readonly bigReply?: number;
  readonly halfLineExit?: boolean;
  readonly ignoreTerm?: boolean;
  readonly grandchild?: boolean;
  readonly grandchildIgnoresTerm?: boolean;
  // A follow-up fails while a file is at this path.
  readonly followUpFailsWhile?: string;
}
const env = process.env;
const args = process.argv.slice(2);
const script = JSON.parse(env["FAKE_AGENT_SCRIPT"] ?? "{}") as Script;
const expected = env["FAKE_AGENT_TOKEN"];
const record = {
  argv: args,
  env: Object.keys(env).sort(),
  token: expected !== undefined && env["LODGE_TOKEN"] === expected,
  session: env["LODGE_SESSION"] ?? null,
  pid: process.pid,
  tty: process.stdout.isTTY === true,
  inputs: [] as string[],
  term: false,
  grandchild: null as number | null,
};
function save(): void {
  const path = env["FAKE_AGENT_RECORD"];
  if (path) writeFileSync(path, JSON.stringify(record));
}
function out(text: string): Promise<void> {
  return new Promise((resolve, reject) =>
    process.stdout.write(text, (error) => (error ? reject(error) : resolve())),
  );
}

if (args[0]?.startsWith("--cloud=")) {
  save();
  if (!record.tty) {
    await out("Error: --cloud requires an interactive terminal.\n");
    process.exit(1);
  }
  await out(
    "\u001b[1mCreated cloud session:\u001b[22m a synthetic task\r\n" +
      "\u001b[1mView:\u001b[22m \u001b[4mhttps://claude.ai/code/session_01Fake?x=1\u001b[24m\r\n" +
      "Resume with: claude --teleport session_01Fake\r\n",
  );
  process.exit(0);
}
if (args[0] !== "-p") process.exit(2);
// The follow-up form as the plan assumes it; every option before `--` is in its fixed place.
if (args[1] === "--cloud") {
  save();
  const form = ["-p", "--cloud", args[2], "--output-format", "json", "--"];
  if (args.length !== 7 || form.some((arg, i) => args[i] !== arg)) {
    process.stderr.write("error: unknown option or a misplaced argument\n");
    process.exit(1);
  }
  if (script.followUpFailsWhile !== undefined && existsSync(script.followUpFailsWhile)) {
    process.stderr.write("error: the cloud session could not be reached\n");
    process.exit(1);
  }
  const answer = { ok: true, session_id: args[2], url: `https://claude.ai/code/${args[2]}` };
  await out(`${JSON.stringify(answer)}\n`);
  process.exit(0);
}
// As Claude Code 2.1.332 parses them; `default` is accepted though its help lists only these.
const MODES = ["acceptEdits", "auto", "bypassPermissions", "manual", "dontAsk", "plan"];
const mode = args[args.indexOf("--permission-mode") + 1];
if (args.includes("--permission-mode") && !(mode === "default" || MODES.includes(mode ?? ""))) {
  process.stderr.write(
    `error: option '--permission-mode <mode>' argument '${mode}' is invalid. Allowed choices are ${MODES.join(", ")}.\n`,
  );
  process.exit(1);
}
if (args.includes("stream-json") && !args.includes("--verbose")) {
  process.stderr.write(
    "Error: When using --print, --output-format=stream-json requires --verbose\n",
  );
  process.exit(1);
}
if (script.ignoreTerm)
  process.on("SIGTERM", () => {
    record.term = true;
    save();
    void out(`${JSON.stringify({ type: "term" })}\n`);
  });
// The grandchild shares the fake's standard output, so that output ends only once it is gone.
const GRANDCHILD = "setTimeout(() => {}, 30000)";
const STUBBORN = `process.on("SIGTERM", () => {}); console.log('{"type":"grandchild"}'); ${GRANDCHILD}`;
if (script.grandchild || script.grandchildIgnoresTerm) {
  const child = Bun.spawn(
    [process.execPath, "-e", script.grandchildIgnoresTerm ? STUBBORN : GRANDCHILD],
    { stdio: ["ignore", "inherit", "ignore"] },
  );
  child.unref();
  record.grandchild = child.pid;
  // A stubborn grandchild is waited for until it catches SIGTERM (bit 15 of SigCgt).
  for (let i = 0; script.grandchildIgnoresTerm && i < 400; i++) {
    const caught = /^SigCgt:\s*([0-9a-f]+)$/mu.exec(
      readFileSync(`/proc/${child.pid}/status`, "utf8"),
    );
    if (caught?.[1] && (BigInt(`0x${caught[1]}`) & (1n << 14n)) !== 0n) break;
    await Bun.sleep(5);
  }
}
save();

let turns = 0;
async function turn(line: string): Promise<void> {
  const reply = script.bigReply
    ? "x".repeat(script.bigReply)
    : (script.replies?.[turns] ?? `reply ${turns + 1}`);
  turns += 1;
  await out(
    `${JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: reply }] } })}\n`,
  );
  if (script.halfLineExit) {
    await out('{"type":"result","res');
    process.exit(0);
  }
  await out(`${JSON.stringify({ type: "result", subtype: "success", result: reply })}\n`);
  JSON.parse(line);
}
let chain = Promise.resolve();
let rest = "";
const decoder = new TextDecoder();
for await (const chunk of Bun.stdin.stream()) {
  const parts = (rest + decoder.decode(chunk, { stream: true })).split("\n");
  rest = parts.pop() ?? "";
  for (const line of parts) {
    record.inputs.push(line);
    save();
    chain = chain.then(() => turn(line));
  }
}
await chain;
save();
process.exit(0);
