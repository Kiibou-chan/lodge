import { CLOSE, type Link, type LinkEvents, oneLine, type Timers } from "#core";
import { cloudAgent } from "./agent-cloud.ts";
import { LOCAL_AGENTS } from "./agents.ts";
import { backoff } from "./backoff.ts";
import { configPath, type RunnerConfig, RunnerError } from "./config.ts";
import { readConfig } from "./config-file.ts";
import { daemon } from "./daemon.ts";
import type { RunnerIo } from "./io.ts";
import { bunSpawner } from "./spawn.ts";
import { runnerUrl, type websocketLink } from "./websocket-link.ts";

// A link welcomed and up this long makes the next reconnect wait 1 second again.
const STEADY = 60_000;
const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

// The close codes after which a reconnect would be refused the same way: serving stops.
const FINAL: Readonly<Record<number, (config: RunnerConfig) => string>> = {
  [CLOSE.versions]: () =>
    "the server runs another version of lodge; install the server's version on this machine and start the runner again",
  [CLOSE.unknown]: (c) =>
    `the server does not know machine ${c.machine} or its key, or the machine was revoked; register this machine again with lodge runner register ${c.server}`,
  [CLOSE.replaced]: (c) =>
    `another runner connected as machine ${c.machine} and replaced this one; run one runner per machine`,
  // The server answers a revoked or unknown machine with a proof no key matches.
  [CLOSE.serverProof]: (c) =>
    `the server at ${c.server} did not prove it holds this machine's key, so the machine was revoked, the server's data was replaced, or another program answers there; register this machine again if it was revoked`,
};

// Timers whose every pending run can be cancelled at once, so nothing outlives serving.
function owned(timers: Timers): Timers & { cancelAll(): void } {
  const pending = new Set<() => void>();
  const keep = (cancel: () => void): (() => void) => {
    const once = () => {
      pending.delete(once);
      cancel();
    };
    pending.add(once);
    return once;
  };
  return {
    after(ms, run) {
      const cancel = keep(
        timers.after(ms, () => {
          pending.delete(cancel);
          run();
        }),
      );
      return cancel;
    },
    every: (ms, run) => keep(timers.every(ms, run)),
    cancelAll() {
      for (const cancel of [...pending]) cancel();
    },
  };
}
function config(io: RunnerIo): { readonly config: RunnerConfig; readonly url: string } | string {
  try {
    const found = readConfig(configPath(io.env, io.home));
    return { config: found, url: runnerUrl(found.server) };
  } catch (error) {
    if (!(error instanceof RunnerError)) throw error;
    return error.message;
  }
}
// Connects, reconnects with backoff, and on SIGINT, SIGTERM, or SIGHUP ends every session before
// it answers; 0 after a signal, 1 when the server refuses this runner for good, 2 without a config.
export async function serveRunner(io: RunnerIo, dial: typeof websocketLink): Promise<number> {
  const found = config(io);
  if (typeof found === "string") {
    io.err(oneLine(`lodge runner serve: ${found}`));
    return 2;
  }
  const { url } = found;
  const { machine } = found.config;
  const timers = owned(io.timers);
  const log = (line: string): void => io.err(line);
  const runner = daemon({
    config: found.config,
    spawner: bunSpawner(timers, log, { isFolder: io.isFolder }),
    local: LOCAL_AGENTS,
    cloud: cloudAgent,
    folders: io.folderSettings,
    timers,
    random: (bytes) => crypto.getRandomValues(new Uint8Array(bytes)),
    log,
    env: io.env,
    version: io.version,
  });
  const retry = backoff(timers);
  const { promise, resolve } = Promise.withResolvers<number>();
  let link: Link | null = null;
  let ending = false;
  let waiting = (): void => {};
  let steady = (): void => {};
  const finish = async (code: number, sentence: string | null): Promise<void> => {
    ending = true;
    waiting();
    await runner.stopAll();
    link?.close(CLOSE.stopping, "the runner is stopping");
    timers.cancelAll();
    if (sentence !== null) io.err(`lodge runner serve: ${sentence}`);
    // Until here a second signal reaches `signalled`, which ignores it; with no listener Bun ends the runner.
    for (const signal of SIGNALS) process.off(signal, signalled);
    resolve(code);
  };
  function signalled(): void {
    if (ending) return;
    log("stopping: ending every session");
    void finish(0, null);
  }
  const closed = (code: number, reason: string): void => {
    link = null;
    steady();
    if (ending) return;
    log(`link closed (${code}): ${oneLine(reason)}`);
    const final = Object.hasOwn(FINAL, code) ? FINAL[code] : undefined;
    if (final !== undefined) void finish(1, final(found.config));
    else waiting = retry.after(connect);
  };
  function connect(): void {
    let events: LinkEvents | null = null;
    let gone = false;
    let made: Link;
    try {
      made = dial(url, machine, runner.nonce(), {
        message: (text) => events?.message(text),
        closed(code, reason) {
          gone = true;
          events?.closed(code, reason);
          closed(code, reason);
        },
      });
    } catch (error) {
      closed(
        1006,
        `the socket could not be opened: ${error instanceof Error ? error.name : "unknown"}`,
      );
      return;
    }
    if (gone) return;
    link = made;
    events = runner.connect(made, () => {
      steady = timers.after(STEADY, () => retry.reset());
    });
  }
  for (const signal of SIGNALS) process.on(signal, signalled);
  connect();
  return promise;
}
