import type { Timers } from "#core";

const FIRST = 1_000;
const MOST = 60_000;

// The wait before each reconnect: 1 second, doubling to 60, back to 1 after a reset.
export function backoff(timers: Timers): {
  after(run: () => void): () => void;
  reset(): void;
} {
  let next = FIRST;
  return {
    after(run) {
      const wait = next;
      next = Math.min(next * 2, MOST);
      return timers.after(wait, run);
    },
    reset() {
      next = FIRST;
    },
  };
}
