import type { TokenCounts } from "./usage.ts";
import type { UsageDelta, UsageTotal } from "./workflow.ts";

const COUNTERS = ["input", "output", "cacheRead", "cacheWrite"] as const;
const ZERO: TokenCounts = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

// The current total less the series' last one; a fresh total when any counter dropped.
function delta(last: TokenCounts | undefined, total: TokenCounts): TokenCounts {
  if (last === undefined || COUNTERS.some((c) => total[c] < last[c])) return total;
  return {
    input: total.input - last.input,
    output: total.output - last.output,
    cacheRead: total.cacheRead - last.cacheRead,
    cacheWrite: total.cacheWrite - last.cacheWrite,
  };
}
function plus(a: TokenCounts, b: TokenCounts): TokenCounts {
  return {
    input: a.input + b.input,
    output: a.output + b.output,
    cacheRead: a.cacheRead + b.cacheRead,
    cacheWrite: a.cacheWrite + b.cacheWrite,
  };
}
/** @public */
// Usage per step and entry from cumulative reports, one series per run and Claude session in `seq`
// order; a report with no stamp is credited to no step and counted on the `start` row.
export function usageTotals(
  deltas: readonly UsageDelta[],
  start: { readonly step: string; readonly entry: number },
): readonly UsageTotal[] {
  const rows = new Map<string, UsageTotal>();
  const row = (step: string, entry: number): UsageTotal => {
    const key = JSON.stringify([step, entry]);
    const found = rows.get(key) ?? { step, entry, counts: ZERO, unknownReports: 0, unstamped: 0 };
    rows.set(key, found);
    return found;
  };
  const put = (next: UsageTotal): void => {
    rows.set(JSON.stringify([next.step, next.entry]), next);
  };
  row(start.step, start.entry);
  const lastOf = new Map<string, TokenCounts>();
  for (const d of [...deltas].sort((a, b) => a.seq - b.seq)) {
    if (d.step === null || d.entry === null) {
      const first = row(start.step, start.entry);
      put({ ...first, unstamped: first.unstamped + 1 });
    }
    const series = JSON.stringify([d.run, d.claudeSession]);
    if (d.total === null) {
      if (d.step !== null && d.entry !== null) {
        const current = row(d.step, d.entry);
        put({ ...current, unknownReports: current.unknownReports + 1 });
      }
      continue;
    }
    const added = delta(lastOf.get(series), d.total);
    lastOf.set(series, d.total);
    if (d.step === null || d.entry === null) continue;
    const current = row(d.step, d.entry);
    put({ ...current, counts: plus(current.counts, added) });
  }
  return [...rows.values()];
}
