import type { TokenCounts, Usage } from "#core";

function mapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function count(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}
// The server refuses a model name longer than this, and more models than MAX_MODELS.
const LONGEST_MODEL = 100;
const MAX_MODELS = 50;
// Claude Code names its locally made messages, which cost no tokens, with this model.
const SYNTHETIC = "<synthetic>";
function modelName(value: unknown): string | null {
  if (typeof value !== "string" || value === SYNTHETIC) return null;
  const name = value
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "")
    .slice(0, LONGEST_MODEL)
    .replace(/\p{Cs}/gu, "")
    .trim();
  return name || null;
}
function sum(a: number, b: number): number {
  return Math.min(a + b, Number.MAX_SAFE_INTEGER);
}
function parsed(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}
// Totals over the main transcript and its subagents', a message counted once by its ID.
export function totalUsage(transcripts: readonly string[]): Usage {
  const byMessage = new Map<string, { readonly model: string; readonly counts: TokenCounts }>();
  let unnamed = 0;
  for (const line of transcripts.flatMap((transcript) => transcript.split("\n"))) {
    const entry = parsed(line);
    if (!mapping(entry) || !mapping(entry["message"])) continue;
    const { id, usage } = entry["message"];
    const model = modelName(entry["message"]["model"]);
    if (model === null || !mapping(usage)) continue;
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
    const total = totals.get(model);
    if (total === undefined && totals.size === MAX_MODELS) continue;
    const before = total ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    totals.set(model, {
      input: sum(before.input, counts.input),
      output: sum(before.output, counts.output),
      cacheRead: sum(before.cacheRead, counts.cacheRead),
      cacheWrite: sum(before.cacheWrite, counts.cacheWrite),
    });
  }
  return Object.fromEntries(totals);
}
