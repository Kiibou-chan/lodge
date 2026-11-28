import type { Timers } from "#core";

interface Pending {
  at: number;
  readonly run: () => void;
  readonly every: number | null;
}
export class FakeTimers implements Timers {
  private now = 0;
  private pending = new Set<Pending>();
  after(ms: number, run: () => void): () => void {
    return this.add({ at: this.now + ms, run, every: null });
  }
  every(ms: number, run: () => void): () => void {
    return this.add({ at: this.now + ms, run, every: ms });
  }
  get count(): number {
    return this.pending.size;
  }
  advance(ms: number): void {
    const until = this.now + ms;
    for (;;) {
      const due = [...this.pending].filter((p) => p.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      this.now = due.at;
      if (due.every === null) this.pending.delete(due);
      else due.at += due.every;
      due.run();
    }
    this.now = until;
  }
  private add(entry: Pending): () => void {
    this.pending.add(entry);
    return () => this.pending.delete(entry);
  }
}
export const REAL_TIMERS: Timers = {
  after(ms, run) {
    const id = setTimeout(run, ms);
    return () => clearTimeout(id);
  },
  every(ms, run) {
    const id = setInterval(run, ms);
    return () => clearInterval(id);
  },
};
