import type { RunKind, Sum } from "../../../shared/runCosts.ts";

export const KIND_WORDS: Readonly<Record<RunKind, string>> = {
  chat: "Project chat",
  planning: "Planning",
  building: "Building",
  judging: "Judging",
  checking: "Checks of what a session wrote",
  merging: "Merging",
};

// What a bar's length is measured in.
export type Measure = "dollars" | "tokens";
export const MEASURES: readonly { readonly id: Measure; readonly title: string }[] = [
  { id: "dollars", title: "Cost" },
  { id: "tokens", title: "Tokens" },
];

const dollarsWords = (dollars: number | null) =>
  dollars === null ? "cost not counted" : `$${dollars.toFixed(dollars >= 0.1 ? 2 : 3)}`;
function tokensWords(tokens: number | null): string {
  if (tokens === null) return "tokens not counted";
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M tokens`;
  if (tokens >= 1000) return `${Math.round(tokens / 1000)}k tokens`;
  return `${tokens} ${tokens === 1 ? "token" : "tokens"}`;
}
export const runsWords = (runs: number) => `${runs} ${runs === 1 ? "run" : "runs"}`;
// A sum as the number beside its bar.
export const sumWords = (sum: Sum) => `${dollarsWords(sum.dollars)} · ${tokensWords(sum.tokens)}`;

// Judging as a share of building: by dollars where both have them, else by tokens.
export function judgingShare(building: Sum, judging: Sum): string | null {
  const key = building.dollars !== null && judging.dollars !== null ? "dollars" : "tokens";
  const [built, judged] = [building[key], judging[key]];
  if (built === null || judged === null || built === 0) return null;
  return `Judging cost ${Math.round((judged / built) * 100)}% of what building cost`;
}
