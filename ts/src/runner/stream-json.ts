import { isObject } from "./config.ts";

export type StreamEvent =
  | { readonly kind: "result"; readonly text: string }
  | { readonly kind: "other" };

// The JSON object on one line of an agent's output, or null for anything else.
export function jsonObject(line: string): Readonly<Record<string, unknown>> | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  return isObject(value) ? value : null;
}
export function streamEvent(line: string): StreamEvent {
  const fields = jsonObject(line);
  if (fields === null || fields["type"] !== "result") return { kind: "other" };
  const text = fields["result"];
  return { kind: "result", text: typeof text === "string" ? text : "" };
}
export function userMessage(text: string): string {
  return JSON.stringify({
    type: "user",
    message: { role: "user", content: [{ type: "text", text }] },
  });
}
