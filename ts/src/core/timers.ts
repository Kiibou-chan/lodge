// Each answers a function that cancels what it scheduled.
/** @public */
export interface Timers {
  every(ms: number, run: () => void): () => void;
  after(ms: number, run: () => void): () => void;
}
