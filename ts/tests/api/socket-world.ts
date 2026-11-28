import { type Hub, runnerSocket, type SocketData } from "#api";
import type { Machine, MachineKeys, OnlineMachine } from "#app";
import {
  type FromRunner,
  frame,
  keyCheck,
  type Link,
  type LinkEvents,
  parseToRunner,
  runnerKey,
  serverKey,
  type ToRunner,
} from "#core";
import { linkPair } from "../core/link-pair.ts";
import { FakeTimers } from "../runner/fake-timers.ts";

export const TOKEN = "lodgem_testvector";
export const KNOWN = "m-3m8qk2";
export const REVOKED = "m-111111";
export const UNKNOWN = "m-000000";
export const NONCE = "A".repeat(43);
const VERSION = "0.3.0";
export const RUNNER_KEY = runnerKey(TOKEN);
export const KEYS: MachineKeys = { server: serverKey(TOKEN), check: keyCheck(RUNNER_KEY) };
export const AUTH = {
  code: 4003,
  reason: "the machine or its key is not known; register the machine again",
};
export const machine = (id: string, revoked: string | null = null): Machine => ({
  id,
  person: "ada",
  label: "desk",
  registered: "2026-11-28T10:00:00+01:00",
  revoked,
});

class FakeHub implements Hub {
  readonly attached: { machine: OnlineMachine; valid: () => Promise<boolean> }[] = [];
  readonly heard: string[] = [];
  online(): readonly OnlineMachine[] {
    return [];
  }
  async start(): Promise<never> {
    throw new Error("not used");
  }
  say(): boolean {
    return false;
  }
  stop(): boolean {
    return false;
  }
  revoke(): void {}
  attach(
    m: OnlineMachine,
    _link: Link,
    valid: () => Promise<boolean>,
  ): LinkEvents & { readonly replaced: boolean } {
    const replaced = this.attached.some((a) => a.machine.id === m.id);
    this.attached.push({ machine: m, valid });
    return {
      message: (text) => this.heard.push(text),
      closed: (code, reason) => this.heard.push(`closed ${code} ${reason}`),
      replaced,
    };
  }
}
export const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

export function world() {
  return over(new FakeHub(), new FakeTimers());
}
// The runner socket over the given hub and the timers it shares with it.
export function over<H extends Hub>(hub: H, timers: FakeTimers) {
  const log: string[] = [];
  const checked: string[] = [];
  const draws: number[] = [];
  const store = new Map<string, { machine: Machine; keys: MachineKeys }>([
    [KNOWN, { machine: machine(KNOWN), keys: KEYS }],
  ]);
  const lookups = { fail: false, hold: null as Promise<void> | null };
  const notes: string[] = [];
  const kept: { secret: string | null; fail: boolean } = { secret: null, fail: false };
  const accounts = {
    async noteLinkReplaced(id: string) {
      notes.push(id);
      return true;
    },
    async handshakeSecret(draw: () => string) {
      if (kept.fail) {
        kept.fail = false;
        throw new Error("store down");
      }
      kept.secret ??= draw();
      return kept.secret;
    },
    async machineKeys(id: string) {
      if (lookups.hold) await lookups.hold;
      if (lookups.fail) throw new Error("store down");
      const found = store.get(id);
      return found && found.machine.revoked === null ? found : null;
    },
  };
  const make = () =>
    runnerSocket({
      hub,
      accounts,
      random: (bytes) => {
        draws.push(bytes);
        return new Uint8Array(bytes).fill(6 + draws.length);
      },
      timers,
      version: VERSION,
      log: (line) => log.push(line),
      check: (key) => {
        checked.push(key);
        return keyCheck(key);
      },
    });
  let socket = make();
  // A new socket over the same store and hub, as after a restart.
  const restart = () => {
    socket = make();
  };
  async function connect(id: string, nonce = NONCE) {
    const data: SocketData = { machine: id, nonce };
    const pair = linkPair();
    const received: ToRunner[] = [];
    pair.a.join({
      message: (text) => socket.message(data, text),
      closed: (code, reason) => socket.close(data, code, reason),
    });
    pair.b.join({
      message(text) {
        const parsed = parseToRunner(text);
        if (parsed.kind !== "parsed") throw new Error(parsed.why);
        received.push(parsed.message);
      },
      closed() {},
    });
    socket.opened(data, pair.a);
    await flush();
    const send = (message: FromRunner) => pair.b.send(frame(message));
    const hello = (key = RUNNER_KEY, version = VERSION) =>
      send({
        type: "hello",
        version,
        live: ["r-3m8qk2"],
        agents: { "claude-code": "default" },
        key,
      });
    return { pair, received, send, hello };
  }
  return {
    hub,
    timers,
    log,
    checked,
    draws,
    store,
    lookups,
    notes,
    kept,
    restart,
    connect,
    stopping: () => socket.stopping(),
  };
}
