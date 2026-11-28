import type { Report, Reporting, Send } from "#hook";

export const TOKEN = "made-up-session-token";
export const TRANSCRIPT = [
  JSON.stringify({ type: "user", message: { role: "user", content: "made-up request" } }),
  JSON.stringify({
    type: "assistant",
    message: {
      id: "msg_1",
      model: "model-large",
      usage: {
        input_tokens: 3,
        output_tokens: 4,
        cache_read_input_tokens: 5,
        cache_creation_input_tokens: 6,
      },
    },
  }),
].join("\n");

export function reporting(
  env: Record<string, string | undefined> = { LODGE_SESSION: "r-abc123", LODGE_TOKEN: TOKEN },
  transcript: (path: string) => Promise<string | null> = async () => TRANSCRIPT,
  fail: (sent: Report) => boolean = () => false,
) {
  const sent: [Report, string | null][] = [];
  const read: string[] = [];
  const send: Send = async (value, token) => {
    sent.push([value, token]);
    if (fail(value)) throw new Error("unreachable server");
  };
  const reports: Reporting = {
    env,
    transcripts: async (path) => {
      read.push(path);
      const text = await transcript(path);
      return text === null ? null : [text];
    },
    send,
  };
  return { reports, sent, read };
}
