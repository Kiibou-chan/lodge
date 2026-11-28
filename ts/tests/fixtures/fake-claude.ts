// Stands in for the claude executable in tests, run as [process.execPath, this file].
import { writeFileSync } from "node:fs";

interface Script {
  readonly replies?: readonly string[];
  readonly delayMs?: number;
  readonly split?: boolean;
  readonly bigReply?: number;
  readonly halfLineExit?: boolean;
  readonly ignoreTerm?: boolean;
  readonly grandchild?: boolean;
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
  busy: 0,
  term: false,
  grandchild: null as number | null,
};
function save(): void {
  const path = env["FAKE_AGENT_RECORD"];
  if (path) writeFileSync(path, JSON.stringify(record));
}
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.min(ms, 1000)));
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
if (script.ignoreTerm)
  process.on("SIGTERM", () => {
    record.term = true;
    save();
  });
if (script.grandchild) {
  const child = Bun.spawn([process.execPath, "-e", "setTimeout(() => {}, 3000)"], {
    stdio: ["ignore", "ignore", "ignore"],
  });
  child.unref();
  record.grandchild = child.pid;
}
save();

let busy = false;
let turns = 0;
async function turn(line: string): Promise<void> {
  busy = true;
  await sleep(script.delayMs ?? 0);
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
  const result = `${JSON.stringify({ type: "result", subtype: "success", result: reply })}\n`;
  if (script.split) {
    await out(result.slice(0, 10));
    await sleep(50);
    await out(result.slice(10));
  } else await out(result);
  busy = false;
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
    if (busy) record.busy += 1;
    save();
    chain = chain.then(() => turn(line));
  }
}
await chain;
save();
process.exit(0);
