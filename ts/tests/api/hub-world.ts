import { runnerHub } from "#api";
import type { HubEvents, OnlineMachine } from "#app";
import {
  type EndReason,
  type FromRunner,
  frame,
  parseToRunner,
  type Start,
  type ToRunner,
} from "#core";
import { linkPair } from "../core/link-pair.ts";
import { FakeTimers } from "../runner/fake-timers.ts";

export const M1 = "m-3m8qk2";
export const M2 = "m-000000";
export const S1 = "r-3m8qk2";
export const S2 = "r-000000";
export const S3 = "r-222222";
export const KEY = "a".repeat(64);
export const machine = (id: string, person = "ada"): OnlineMachine => ({
  id,
  person,
  label: "desk",
  live: 0,
  agents: { "claude-code": "default", cloud: "" },
});
export const START: Start = {
  type: "start",
  session: S1,
  project: "demo",
  task: "k-3m8qk2",
  agent: "claude-code",
  brief: "lodge: do the task",
  token: "lodge_secret0token",
  mode: "default",
  starter: "person",
  root: "k-3m8qk2",
  depth: 0,
};
export const CLOUD: Start = { ...START, agent: "cloud", token: null, mode: "" };

class Events implements HubEvents {
  readonly calls: string[] = [];
  readonly placed = new Set<string>();
  keep: readonly string[] | null = null;
  hang = false;
  failWelcome = false;
  async welcome(m: string, live: readonly string[]): Promise<readonly string[]> {
    this.calls.push(`welcome ${m} [${live.join(",")}]`);
    if (this.failWelcome) throw new Error("store down");
    return this.keep ?? live;
  }
  placedOn(m: string, session: string): Promise<boolean> {
    this.calls.push(`placedOn ${m} ${session}`);
    if (this.hang) return new Promise(() => {});
    return Promise.resolve(this.placed.has(`${m} ${session}`));
  }
  // The error a reply handler throws for this session and text, if any.
  refuseReply: (session: string, text: string) => string | null = () => null;
  async reply(m: string, session: string, text: string): Promise<void> {
    const refusal = this.refuseReply(session, text);
    if (refusal !== null) throw new Error(refusal);
    this.calls.push(`reply ${m} ${session} ${text}`);
  }
  async relayed(m: string, session: string, upTo: number): Promise<void> {
    this.calls.push(`relayed ${m} ${session} ${upTo}`);
  }
  async declined(m: string, session: string, upTo: number): Promise<void> {
    this.calls.push(`declined ${m} ${session} ${upTo}`);
  }
  async exited(
    m: string,
    session: string,
    code: number | null,
    reason: EndReason | null,
  ): Promise<void> {
    this.calls.push(`exited ${m} ${session} ${code} ${JSON.stringify(reason)}`);
  }
  // Run once the machine is welcomed, as the relay's resend runs.
  onWelcomed: (m: string) => void | Promise<void> = () => {};
  async welcomed(m: string): Promise<void> {
    this.calls.push(`welcomed ${m}`);
    await this.onWelcomed(m);
  }
  async lost(m: string): Promise<void> {
    this.calls.push(`lost ${m}`);
  }
}
export const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

export function world() {
  const timers = new FakeTimers();
  const events = new Events();
  const log: string[] = [];
  const valid = { ok: true };
  const hub = runnerHub(
    () => events,
    timers,
    (line) => log.push(line),
  );
  function connect(m: OnlineMachine = machine(M1)) {
    const pair = linkPair();
    const received: ToRunner[] = [];
    const server = hub.attach(m, pair.a, async () => valid.ok);
    pair.a.join(server);
    pair.b.join({
      message(text) {
        const parsed = parseToRunner(text);
        if (parsed.kind !== "parsed") throw new Error(parsed.why);
        received.push(parsed.message);
      },
      closed() {},
    });
    const send = (message: FromRunner) => pair.b.send(frame(message));
    const hello = async (live: readonly string[] = []) => {
      send({ type: "hello", version: "0.3.0", live, agents: m.agents, key: KEY });
      await flush();
    };
    return { pair, received, send, hello, raw: (text: string) => pair.b.send(text) };
  }
  return { hub, timers, events, log, valid, connect };
}
