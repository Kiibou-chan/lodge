import { createInterface } from "node:readline";
import { SESSION_TOOLS } from "./toolList.ts";

// The program a real session's command line starts to reach its chat: it lists the session's
// tools and passes each call on to the prototype's server. It speaks the Model Context Protocol
// over its standard input and output, one JSON message a line, and of that only what listing and
// calling tools needs.
const PROTOCOL = "2025-06-18";
const origin = process.env["LODGE_ORIGIN"] ?? "";
const project = process.env["LODGE_PROJECT"] ?? "";
// The plan whose own chat the session is in; empty in the project's chat.
const thread = process.env["LODGE_THREAD"] ?? "";
const place = thread === "" ? { project } : { project, thread };
// The tools of this turn: those that need something only where the turn has it.
const has = {
  folder: process.env["LODGE_FILES"] === "1",
  list: process.env["LODGE_LIST"] === "1",
  project: thread === "",
  plan: thread !== "",
};
const tools = SESSION_TOOLS.filter((each) => !each.where || has[each.where]);

interface Message {
  readonly id?: string | number;
  readonly method?: string;
  readonly params?: {
    readonly protocolVersion?: string;
    readonly name?: string;
    readonly arguments?: Readonly<Record<string, unknown>>;
    readonly _meta?: Readonly<Record<string, unknown>>;
  };
}
const answered = (text: string, isError: boolean) => ({
  content: [{ type: "text", text }],
  isError,
});

// Where the command line names the call a request stands for, as the model's output numbers it.
const USE_ID = "claudecode/toolUseId";
// What marks a read as the session's, since the page reads through the same operations.
const BY_SESSION = { by: "session" };
// One call, as the server answers it. A refusal is an answer the session reads, not a failure.
async function call(name: string, sent: Readonly<Record<string, unknown>>, use: unknown) {
  const tool = tools.find((each) => each.name === name);
  if (!tool) return answered(`no tool "${name}"`, true);
  const [operation, body] = tool.reads
    ? [name, { ...sent, ...tool.reads, ...BY_SESSION, ...place }]
    : ["chat-call", { ...sent, tool: name, ...place, use }];
  const response = await fetch(`${origin}/api/v1/${operation}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const answer = (await response.json()) as {
    result?: unknown;
    error?: { message?: string };
  };
  if (!response.ok) return answered(answer.error?.message ?? `${operation} failed`, true);
  const refusal = (answer.result as { error?: unknown } | null)?.error;
  return typeof refusal === "string"
    ? answered(refusal, true)
    : answered(JSON.stringify(answer.result ?? {}), false);
}

async function resultOf(message: Message): Promise<unknown> {
  switch (message.method) {
    case "initialize":
      return {
        protocolVersion: message.params?.protocolVersion ?? PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: "lodge", version: "0" },
      };
    case "ping":
      return {};
    case "tools/list":
      return {
        tools: tools.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
        })),
      };
    case "tools/call":
      return call(
        message.params?.name ?? "",
        message.params?.arguments ?? {},
        message.params?._meta?.[USE_ID],
      ).catch((error: unknown) =>
        answered(error instanceof Error ? error.message : String(error), true),
      );
    default:
      throw new Error(`Method not found: ${message.method ?? ""}`);
  }
}

const send = (reply: Readonly<Record<string, unknown>>) =>
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...reply })}\n`);

for await (const line of createInterface({ input: process.stdin })) {
  if (line.trim() === "") continue;
  const message = JSON.parse(line) as Message;
  // A message without an ID is a notice and takes no answer.
  if (message.id === undefined) continue;
  const { id } = message;
  void resultOf(message).then(
    (result) => send({ id, result }),
    (error: unknown) => send({ id, error: { code: -32601, message: String(error) } }),
  );
}
