import type { Child, Spawner } from "#runner";

// A Child with no process behind it: the test plays the agent's standard output and exit.
export class MemoryChild implements Child {
  readonly written: string[] = [];
  readonly late: string[] = [];
  inputEnded = false;
  stopped = false;
  // When set, standard output stays open after exit until `close()`, as when a grandchild holds it.
  linger = false;
  stderr = "";
  // When set, standard error stays open after exit, as when a grandchild holds it.
  errorsOpen = false;
  // Standard output was ended by a line over the limit.
  cut = false;
  readonly exited: Promise<number | null>;
  private settle: (code: number | null) => void = () => {};
  private readonly pending: string[] = [];
  private wake: (() => void) | null = null;
  private over = false;
  constructor() {
    this.exited = new Promise((resolve) => {
      this.settle = resolve;
    });
  }
  write(line: string): void {
    (this.over ? this.late : this.written).push(line);
  }
  endInput(): void {
    this.inputEnded = true;
  }
  emit(line: string): void {
    this.pending.push(line);
    this.wake?.();
  }
  close(): void {
    this.linger = false;
    this.wake?.();
  }
  exit(code: number | null): void {
    this.over = true;
    this.wake?.();
    this.settle(code);
  }
  async *lines(): AsyncIterable<string> {
    for (;;) {
      const line = this.pending.shift();
      if (line !== undefined) yield line;
      else if (this.over && !this.linger) return;
      else
        await new Promise<void>((resolve) => {
          this.wake = resolve;
        });
    }
  }
  async errors(): Promise<string> {
    await this.exited;
    if (this.errorsOpen) await new Promise(() => {});
    return this.stderr;
  }
  cutOff(): boolean {
    return this.cut;
  }
  // When set, `stop()` resolves only once this does, as a process slow to die.
  dying: Promise<void> | null = null;
  async stop(): Promise<void> {
    this.stopped = true;
    await this.dying;
    this.exit(null);
  }
}
export interface Spawned {
  readonly argv: readonly string[];
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
}
// Hands out the children in order, one per spawn.
export function recordingSpawner(...children: Child[]): { spawner: Spawner; spawned: Spawned[] } {
  const spawned: Spawned[] = [];
  const spawner: Spawner = {
    pipe(argv, cwd, env) {
      const child = children[spawned.length];
      if (!child) throw new Error("no child left to spawn");
      spawned.push({ argv, cwd, env });
      return child;
    },
    terminal() {
      throw new Error("a local agent never asks for a terminal");
    },
  };
  return { spawner, spawned };
}
