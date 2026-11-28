export interface TokenCounts {
  readonly input: number;
  readonly output: number;
  readonly cacheRead: number;
  readonly cacheWrite: number;
}
export type Usage = Readonly<Record<string, TokenCounts>>;

function mapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function count(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}
function parsed(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}
export function totalUsage(transcript: string): Usage {
  const byMessage = new Map<string, { readonly model: string; readonly counts: TokenCounts }>();
  let unnamed = 0;
  for (const line of transcript.split("\n")) {
    const entry = parsed(line);
    if (!mapping(entry) || !mapping(entry["message"])) continue;
    const { id, model, usage } = entry["message"];
    if (typeof model !== "string" || !model || !mapping(usage)) continue;
    const counts = {
      input: count(usage["input_tokens"]),
      output: count(usage["output_tokens"]),
      cacheRead: count(usage["cache_read_input_tokens"]),
      cacheWrite: count(usage["cache_creation_input_tokens"]),
    };
    byMessage.set(typeof id === "string" && id ? `id:${id}` : `line:${unnamed++}`, {
      model,
      counts,
    });
  }
  const totals = new Map<string, TokenCounts>();
  for (const { model, counts } of byMessage.values()) {
    const sum = totals.get(model) ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    totals.set(model, {
      input: sum.input + counts.input,
      output: sum.output + counts.output,
      cacheRead: sum.cacheRead + counts.cacheRead,
      cacheWrite: sum.cacheWrite + counts.cacheWrite,
    });
  }
  return Object.fromEntries(totals);
}
