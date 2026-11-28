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
  const folders: (string | null)[] = [];
  const send: Send = async (value, token, cwd) => {
    sent.push([value, token]);
    folders.push(cwd);
    if (fail(value)) throw new Error("unreachable server");
  };
  const reports: Reporting = {
    env,
    transcript: async (path) => {
      read.push(path);
      return await transcript(path);
    },
    send,
  };
  return { reports, sent, read, folders };
}
