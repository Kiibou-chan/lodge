import type { Timers } from "#core";
import { isFolder } from "./config-file.ts";
import { LINE_LIMIT, LineTooLong, splitLines } from "./lines.ts";
import { Queue } from "./queue.ts";

const KILL_AFTER = 10_000;
// How often an ending group is checked; a reused group ID is a risk only inside one interval.
const GROUP_POLL = 100;
// How long a terminal may still deliver output after its child exits.
const TERMINAL_DRAIN = 1_000;

export interface Child {
  // One line to standard input; after exit, ignored and logged by kind.
  write(line: string): void;
  endInput(): void;
  // Standard output by line; a last line without newline at exit is dropped.
  lines(): AsyncIterable<string>;
  // Resolves once the main process exits, by then any rest of its group has had SIGTERM.
  readonly exited: Promise<number | null>;
  // SIGTERM to the group, SIGKILL after 10 s on the injected timer; resolves once the group is
  // empty or has had SIGKILL, and the main process has exited.
  stop(): Promise<void>;
}
export interface Spawner {
  pipe(argv: readonly string[], cwd: string, env: Readonly<Record<string, string>>): Child;
  // Closes the terminal when the child exits or stops.
  terminal(argv: readonly string[], cwd: string, env: Readonly<Record<string, string>>): Child;
}
type Kill = (pid: number, signal: "SIGTERM" | "SIGKILL" | 0) => void;

class Output {
  private readonly queue = new Queue<string>();
  private readonly split: (chunk: string) => readonly string[];
  private readonly decoder = new TextDecoder();
  private over = false;
  // Ends the child once a line is over the limit.
  overflow = (): void => {};
  constructor(
    limit: number,
    private readonly log: (line: string) => void,
  ) {
    this.split = splitLines(limit);
  }
  push(bytes: Uint8Array): void {
    if (this.over) return;
    try {
      for (const line of this.split(this.decoder.decode(bytes, { stream: true })))
        this.queue.push(line);
    } catch (error) {
      if (!(error instanceof LineTooLong)) throw error;
      this.over = true;
      this.log("output line over the limit; session ended");
      this.queue.end();
      this.overflow();
    }
  }
  end(): void {
    this.queue.end();
  }
  lines(): AsyncIterable<string> {
    return this.queue.read();
  }
}
// To the whole group; false once the group is empty or the signal failed.
function signal(
  kill: Kill,
  log: (line: string) => void,
  pid: number,
  name: "SIGTERM" | "SIGKILL" | 0,
): boolean {
  try {
    kill(-pid, name);
    return true;
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    if (code !== "ESRCH") log(`signal failed: ${typeof code === "string" ? code : "unknown"}`);
    return false;
  }
}
interface Process {
  readonly pid: number;
  readonly exited: Promise<unknown>;
  readonly exitCode: number | null;
}
interface Settings {
  readonly timers: Timers;
  readonly log: (line: string) => void;
  readonly kill: Kill;
}
function child(
  proc: Process,
  output: Output,
  { timers, log, kill }: Settings,
  input: { write(line: string): void; end(): void } | null,
): Child {
  let done = false;
  let inputEnded = false;
  let ending: Promise<void> | null = null;
  let emptied = (): void => {};
  const send = (name: "SIGTERM" | "SIGKILL" | 0): boolean => signal(kill, log, proc.pid, name);
  const end = (): Promise<void> => {
    ending ??= new Promise<void>((resolve) => {
      if (!send("SIGTERM")) return resolve();
      let waited = 0;
      const cancel = timers.every(GROUP_POLL, () => {
        waited += GROUP_POLL;
        if (!send(0)) emptied();
        else if (waited >= KILL_AFTER) {
          log("killed after 10 s");
          send("SIGKILL");
          emptied();
        }
      });
      emptied = () => {
        cancel();
        resolve();
      };
    });
    return ending;
  };
  const exited = proc.exited.then(() => {
    done = true;
    if (!ending) void end();
    else if (!send(0)) emptied();
    return proc.exitCode;
  });
  output.overflow = () => void end();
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
      await end();
      await exited;
    },
  };
}
export function bunSpawner(
  timers: Timers,
  log: (line: string) => void,
  options: {
    // Posix spawn reports a missing folder and a missing executable alike, so it is asked first.
    readonly isFolder: (path: string) => boolean;
    readonly lineLimit?: number;
    readonly kill?: Kill;
  },
): Spawner {
  const settings: Settings = {
    timers,
    log,
    kill: options.kill ?? ((pid, name) => void process.kill(pid, name)),
  };
  const limit = options.lineLimit ?? LINE_LIMIT;
  const folder = (cwd: string): void => {
    if (!options.isFolder(cwd))
      throw new Error("the session's folder does not exist or is not a folder");
  };
  return {
    pipe(argv, cwd, env) {
      folder(cwd);
      const proc = Bun.spawn({
        cmd: [...argv],
        cwd,
        env: { ...env },
        stdin: "pipe",
        stdout: "pipe",
        stderr: "ignore",
        detached: true,
      });
      const output = new Output(limit, log);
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
      return child(proc, output, settings, {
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
      folder(cwd);
      const output = new Output(limit, log);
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
      return child(proc, output, settings, null);
    },
  };
}
// The runner's spawner: a session's folder must be an existing folder.
export function runnerSpawner(timers: Timers, log: (line: string) => void): Spawner {
  return bunSpawner(timers, log, { isFolder });
}
