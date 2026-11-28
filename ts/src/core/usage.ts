export interface TokenCounts {
  readonly input: number;
  readonly output: number;
  readonly cacheRead: number;
  readonly cacheWrite: number;
}
// Token counts by model name.
export type Usage = Readonly<Record<string, TokenCounts>>;
