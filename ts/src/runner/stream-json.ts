export type StreamEvent =
  | { readonly kind: "result"; readonly text: string }
  | { readonly kind: "other" };

function parsed(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}
export function streamEvent(line: string): StreamEvent {
  const event = parsed(line);
  if (typeof event !== "object" || event === null || Array.isArray(event)) return { kind: "other" };
  const fields = event as Readonly<Record<string, unknown>>;
  if (fields["type"] !== "result") return { kind: "other" };
  const text = fields["result"];
  return { kind: "result", text: typeof text === "string" ? text : "" };
}
export function userMessage(text: string): string {
  return JSON.stringify({
    type: "user",
    message: { role: "user", content: [{ type: "text", text }] },
  });
}
