import type { Timers } from "#core";
import { splitLines } from "./lines.ts";
import { Queue } from "./queue.ts";

const KILL_AFTER = 10_000;
// How long a terminal may still deliver output after its child exits.
const TERMINAL_DRAIN = 1_000;

export interface Child {
  // One line to standard input; after exit, ignored and logged by kind.
  write(line: string): void;
  endInput(): void;
  // Standard output by line; a last line without newline at exit is dropped.
  lines(): AsyncIterable<string>;
  readonly exited: Promise<number | null>;
  // SIGTERM to the group, SIGKILL after 10 s on the injected timer.
  stop(): Promise<void>;
}
export interface Spawner {
  pipe(argv: readonly string[], cwd: string, env: Readonly<Record<string, string>>): Child;
  // Closes the terminal when the child exits or stops.
  terminal(argv: readonly string[], cwd: string, env: Readonly<Record<string, string>>): Child;
}

class Output {
  private readonly queue = new Queue<string>();
  private readonly split = splitLines();
  private readonly decoder = new TextDecoder();
  push(bytes: Uint8Array): void {
    for (const line of this.split(this.decoder.decode(bytes, { stream: true })))
      this.queue.push(line);
  }
  end(): void {
    this.queue.end();
  }
  lines(): AsyncIterable<string> {
    return this.queue.read();
  }
}
function signal(pid: number, name: "SIGTERM" | "SIGKILL"): void {
  try {
    process.kill(-pid, name);
  } catch (error) {
    if ((error as { code?: unknown }).code !== "ESRCH") throw error;
  }
}
interface Process {
  readonly pid: number;
  readonly exited: Promise<unknown>;
  readonly exitCode: number | null;
}
function child(
  proc: Process,
  output: Output,
  timers: Timers,
  log: (line: string) => void,
  input: { write(line: string): void; end(): void } | null,
): Child {
  let done = false;
  let inputEnded = false;
  const exited = proc.exited.then(() => {
    done = true;
    return proc.exitCode;
  });
  return {
    write(line) {
      if (!input) log("terminal input ignored");
      else if (done) log("write after exit ignored");
      else if (inputEnded) log("write after end of input ignored");
      else input.write(line);
    },
    endInput() {
      if (done || inputEnded || !input) return;
      inputEnded = true;
      input.end();
    },
    lines: () => output.lines(),
    exited,
    async stop() {
      if (done) return;
      signal(proc.pid, "SIGTERM");
      const cancel = timers.after(KILL_AFTER, () => {
        log("killed after 10 s");
        signal(proc.pid, "SIGKILL");
      });
      await exited;
      cancel();
      signal(proc.pid, "SIGKILL");
    },
  };
}
export function bunSpawner(timers: Timers, log: (line: string) => void): Spawner {
  return {
    pipe(argv, cwd, env) {
      const proc = Bun.spawn({
        cmd: [...argv],
        cwd,
        env: { ...env },
        stdin: "pipe",
        stdout: "pipe",
        stderr: "ignore",
        detached: true,
      });
      const output = new Output();
      void (async () => {
        try {
          for await (const bytes of proc.stdout) output.push(bytes);
        } catch {
          log("output read failed");
        } finally {
          output.end();
        }
      })();
      const stdin = proc.stdin;
      return child(proc, output, timers, log, {
        write(line) {
          try {
            stdin.write(`${line}\n`);
            stdin.flush();
          } catch {
            log("write to a closed input ignored");
          }
        },
        end() {
          try {
            stdin.end();
          } catch {
            log("end of a closed input ignored");
          }
        },
      });
    },
    terminal(argv, cwd, env) {
      const output = new Output();
      let closed = false;
      const close = (): void => {
        if (closed) return;
        closed = true;
        output.end();
        proc.terminal?.close();
      };
      const proc = Bun.spawn([...argv], {
        cwd,
        env: { ...env },
        detached: true,
        terminal: {
          data: (_terminal, bytes) => output.push(bytes),
          exit: close,
        },
      });
      void proc.exited.then(() => timers.after(TERMINAL_DRAIN, close));
      return child(proc, output, timers, log, null);
    },
  };
}
