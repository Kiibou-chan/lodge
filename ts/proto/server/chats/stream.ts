// One thing a model's run put out, as the Claude command line's stream of JSON messages tells it.
export type Said =
  // What the model thought, as the summary the stream carries of it.
  | { readonly kind: "thinking"; readonly text: string }
  // What it wrote outside any tool.
  | { readonly kind: "text"; readonly text: string }
  | {
      readonly kind: "use";
      readonly id: string;
      // The message of the model it came in: the calls of one message are made before the model
      // reads the answer to any of them.
      readonly message: string;
      readonly name: string;
      readonly input: Readonly<Record<string, unknown>>;
    }
  | {
      readonly kind: "result";
      readonly id: string;
      readonly failed: boolean;
      readonly text: string;
    }
  // The run's last message: how long it took, what it cost, and the answer it ends with.
  | {
      readonly kind: "end";
      readonly ms: number | null;
      readonly cost: number | null;
      // Every token the run read and wrote, cached ones included.
      readonly tokens: number | null;
      readonly answer: string;
    };

// The longest tool answer kept; a session's read of a long chat is longer than is worth keeping.
const RESULT_LENGTH = 20_000;

interface Block {
  readonly type?: string;
  readonly id?: string;
  readonly name?: string;
  readonly input?: Readonly<Record<string, unknown>>;
  readonly tool_use_id?: string;
  readonly is_error?: boolean;
  readonly thinking?: string;
  readonly text?: string;
  readonly content?: unknown;
}
interface Message {
  readonly type?: string;
  readonly message?: { readonly id?: string; readonly content?: unknown };
  readonly duration_ms?: number;
  readonly total_cost_usd?: number;
  readonly usage?: Readonly<Record<string, unknown>>;
  readonly result?: string;
}

// The sum of a run's token counts, as its last message gives them.
const tokensIn = (usage: Message["usage"]) =>
  usage === undefined
    ? null
    : Object.entries(usage)
        .filter(([key, value]) => key.endsWith("_tokens") && typeof value === "number")
        .reduce((sum, [, value]) => sum + (value as number), 0);

// A tool's answer as text: the stream gives it as a text or as a list of text blocks.
function answerText(content: unknown): string {
  const text =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? (content as Block[]).map((each) => each.text ?? "").join("\n")
        : "";
  return text.length > RESULT_LENGTH
    ? `${text.slice(0, RESULT_LENGTH)}\n… (${text.length - RESULT_LENGTH} more characters)`
    : text;
}

function saidIn(block: Block, message: string): Said | null {
  switch (block.type) {
    case "thinking":
      return block.thinking ? { kind: "thinking", text: block.thinking } : null;
    case "text":
      return block.text?.trim() ? { kind: "text", text: block.text } : null;
    case "tool_use":
      return {
        kind: "use",
        id: block.id ?? "",
        message,
        name: block.name ?? "",
        input: block.input ?? {},
      };
    case "tool_result":
      return {
        kind: "result",
        id: block.tool_use_id ?? "",
        failed: block.is_error === true,
        text: answerText(block.content),
      };
    default:
      return null;
  }
}

function saidOn(line: string): readonly Said[] {
  let message: Message;
  try {
    message = JSON.parse(line) as Message;
  } catch {
    return [];
  }
  if (message.type === "result")
    return [
      {
        kind: "end",
        ms: message.duration_ms ?? null,
        cost: message.total_cost_usd ?? null,
        tokens: tokensIn(message.usage),
        answer: message.result ?? "",
      },
    ];
  const content = message.message?.content;
  if (!Array.isArray(content)) return [];
  return (content as Block[]).flatMap((block) => saidIn(block, message.message?.id ?? "") ?? []);
}

// Reads a run's output, one JSON message a line, and tells of each thing the model put out.
export async function readStream(output: ReadableStream<Uint8Array>, heard: (said: Said) => void) {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of output) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) for (const said of saidOn(line)) heard(said);
  }
  for (const said of saidOn(rest)) heard(said);
}

// The command line's arguments that make a run put out this stream, with its thinking summarised.
export const STREAM_ARGUMENTS = [
  "--output-format",
  "stream-json",
  "--verbose",
  "--thinking-display",
  "summarized",
] as const;
