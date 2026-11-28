import {
  type FromRunner,
  frame,
  parseFromRunner,
  proof,
  type Start,
  serverKey,
  type ToRunner,
} from "#core";
import {
  type Daemon,
  type DaemonDeps,
  daemon,
  type FolderSettings,
  LOCAL_AGENTS,
  type RunnerConfig,
  type Spawner,
} from "#runner";
import { linkPair } from "../core/link-pair.ts";
import { FakeTimers } from "./fake-timers.ts";
import { MemoryChild, type Spawned } from "./memory-child.ts";

export const MACHINE_TOKEN = `lodgem_${"q7".repeat(26)}`;
export const SESSION_TOKEN = "lodge_k7q2v9x4m3n8p5r6t1w0y2z4a6b8c0";
export const BRIEF = "A synthetic brief about the widget catalogue, written for the daemon.";
const SERVER = "https://lodge.example.org";
export const CONFIG: RunnerConfig = {
  server: SERVER,
  machine: "m-abc234",
  token: MACHINE_TOKEN,
  projects: { work: ["/srv/one", "/srv/two"] },
  agents: {
    "claude-code": { executable: ["/opt/example/claude"], mode: "default" },
    codex: { executable: ["/opt/example/codex"], mode: "read-only" },
  },
  limit: 2,
};
export const ENV = { HOME: "/home/example", PATH: "/usr/bin", LODGE_TOKEN: "the runner's own" };
export function start(changes: Partial<Start> = {}): Start {
  return {
    type: "start",
    session: "r-aaaaaa",
    project: "work",
    task: "k-bbbbbb",
    agent: "claude-code",
    brief: BRIEF,
    token: SESSION_TOKEN,
    mode: "default",
    starter: "person",
    root: "k-bbbbbb",
    depth: 0,
    ...changes,
  };
}
// One MemoryChild per spawn.
export function memorySpawner(): {
  spawner: Spawner;
  spawned: Spawned[];
  children: MemoryChild[];
} {
  const spawned: Spawned[] = [];
  const children: MemoryChild[] = [];
  return {
    spawned,
    children,
    spawner: {
      pipe(argv, cwd, env) {
        spawned.push({ argv, cwd, env });
        const child = new MemoryChild();
        children.push(child);
        return child;
      },
      terminal() {
        throw new Error("no terminal in these tests");
      },
    },
  };
}
const MATCHING: FolderSettings = async () => ({ server: SERVER, project: "work" });
// Lets every pending promise and the chains behind it run; no real time passes.
export async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise<void>((resolve) => setImmediate(resolve));
}
export interface FakeServer {
  readonly got: FromRunner[];
  readonly closed: { code: number; reason: string } | null;
  send(message: ToRunner): boolean;
  sendText(text: string): boolean;
  // Sends the right challenge.
  challenge(): void;
  // Sends the right challenge and the welcome.
  handshake(live?: readonly string[]): Promise<void>;
  drop(): void;
  // Every later send from the runner answers false.
  cut(): void;
}
export function connect(runner: Daemon, ready?: () => void): FakeServer {
  const { a: runnerEnd, b: serverEnd } = linkPair();
  const got: FromRunner[] = [];
  let closed: { code: number; reason: string } | null = null;
  const nonce = runner.nonce();
  serverEnd.join({
    message(text) {
      const parsed = parseFromRunner(text);
      if (parsed.kind !== "parsed") throw new Error(`the daemon sent a bad frame: ${parsed.why}`);
      got.push(parsed.message);
    },
    closed(code, reason) {
      closed = { code, reason };
    },
  });
  runnerEnd.join(runner.connect(runnerEnd, ready));
  const server: FakeServer = {
    got,
    get closed() {
      return closed;
    },
    send: (message) => serverEnd.send(frame(message)),
    sendText: (text) => serverEnd.send(text),
    challenge() {
      server.send({ type: "challenge", proof: proof(serverKey(MACHINE_TOKEN), nonce) });
    },
    async handshake(live = []) {
      server.challenge();
      server.send({ type: "welcome", machine: CONFIG.machine, live });
      await settle();
    },
    drop: () => {
      serverEnd.writable = false;
    },
    cut: () => {
      runnerEnd.writable = false;
    },
  };
  return server;
}
export function world(changes: Partial<DaemonDeps> = {}): {
  runner: Daemon;
  deps: DaemonDeps;
  timers: FakeTimers;
  logged: string[];
  memory: ReturnType<typeof memorySpawner>;
} {
  const timers = new FakeTimers();
  const logged: string[] = [];
  const memory = memorySpawner();
  let drawn = 0;
  const deps: DaemonDeps = {
    config: CONFIG,
    spawner: memory.spawner,
    local: LOCAL_AGENTS,
    cloud: null,
    folders: MATCHING,
    timers,
    random: (bytes) => new Uint8Array(bytes).fill(++drawn),
    log: (line) => logged.push(line),
    env: ENV,
    version: "0.3.0",
    ...changes,
  };
  return { runner: daemon(deps), deps, timers, logged, memory };
}
export function result(text: string): string {
  return JSON.stringify({ type: "result", subtype: "success", result: text });
}
