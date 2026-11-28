import type { HubEvents, OnlineMachine, RunnerHub, StartAnswer } from "#app";
import {
  type FromRunner,
  frame,
  type Link,
  type LinkEvents,
  parseFromRunner,
  type Start,
  type Timers,
  type ToRunner,
} from "#core";
import { closeLink, frameRefused, type LinkClose, REASONS } from "./runner-close.ts";

export interface Hub extends RunnerHub {
  // After the proofs; closes an older link of the machine. `valid` is asked at every ping.
  attach(machine: OnlineMachine, link: Link, valid?: () => Promise<boolean>): LinkEvents;
}
const PING_MS = 30_000;
const SILENCE_MS = 90_000;
const START_MS = 90_000;
// Frames received and not yet handled, per link, and their total size.
const QUEUED_FRAMES = 64;
const QUEUED_BYTES = 8 * 1024 * 1024;
const PENDING_STARTS = 64;
// Sessions whose last `say` is remembered, across all machines.
const SAYS = 4096;

interface Pending {
  readonly start: Start;
  readonly answer: (answer: StartAnswer) => void;
  readonly cancel: () => void;
}
interface Said {
  readonly machine: string;
  readonly upTo: number;
  readonly cloud: string | null;
}
interface Attached {
  machine: OnlineMachine;
  readonly link: Link;
  saidHello: boolean;
  welcomed: boolean;
  closed: boolean;
  queue: Promise<void>;
  queued: number;
  bytes: number;
  readonly pending: Map<string, Pending>;
  readonly stopPing: () => void;
  stopSilence: () => void;
}

export function runnerHub(
  events: () => HubEvents,
  timers: Timers,
  log: (line: string) => void,
): Hub {
  const links = new Map<string, Attached>();
  const says = new Map<string, Said>();
  const drop = (at: Attached, type: string) =>
    log(`runner ${at.machine.id}: dropped a ${type} frame`);

  function end(at: Attached, close: LinkClose | null): void {
    if (at.closed) return;
    at.closed = true;
    at.stopPing();
    at.stopSilence();
    for (const pending of at.pending.values()) {
      pending.cancel();
      pending.answer({ kind: "lost" });
    }
    at.pending.clear();
    if (close) closeLink(at.link, close);
    if (links.get(at.machine.id) !== at) return;
    links.delete(at.machine.id);
    events()
      .lost(at.machine.id)
      .catch(() => log(`runner ${at.machine.id}: reporting the lost link failed`));
  }
  function send(at: Attached, message: ToRunner): boolean {
    if (at.closed) return false;
    if (at.link.send(frame(message))) return true;
    end(at, REASONS.notReading);
    return false;
  }
  function welcomed(machine: string): Attached | null {
    const at = links.get(machine);
    return at?.welcomed && !at.closed ? at : null;
  }
  function remember(session: string, said: Said): void {
    says.delete(session);
    says.set(session, said);
    if (says.size > SAYS) says.delete(says.keys().next().value as string);
  }
  async function placed(at: Attached, session: string): Promise<boolean> {
    return events().placedOn(at.machine.id, session);
  }
  function settle(at: Attached, message: FromRunner & { type: "started" | "refused" }): void {
    const pending = at.pending.get(message.session);
    const fits =
      pending !== undefined &&
      (message.type === "refused" ||
        (pending.start.agent === "cloud"
          ? message.cloud !== null && message.mode === ""
          : message.cloud === null && message.mode === pending.start.mode));
    if (!pending || !fits) {
      drop(at, message.type);
      return;
    }
    at.pending.delete(message.session);
    pending.cancel();
    if (message.type === "refused") {
      pending.answer({ kind: "refused", reason: message.reason });
      return;
    }
    if (message.cloud === null) at.machine = { ...at.machine, live: at.machine.live + 1 };
    pending.answer({ kind: "started", mode: message.mode, cloud: message.cloud });
  }
  async function act(at: Attached, message: FromRunner): Promise<void> {
    const id = at.machine.id;
    switch (message.type) {
      case "hello": {
        const live = await events().welcome(id, message.live);
        if (at.closed || !send(at, { type: "welcome", machine: id, live })) return;
        at.machine = { ...at.machine, live: live.length };
        at.welcomed = true;
        return;
      }
      case "started":
      case "refused":
        return settle(at, message);
      case "reply":
        if (!(await placed(at, message.session))) return drop(at, message.type);
        return events().reply(id, message.session, message.text);
      case "exited":
        if (!(await placed(at, message.session))) return drop(at, message.type);
        says.delete(message.session);
        at.machine = { ...at.machine, live: Math.max(0, at.machine.live - 1) };
        return events().exited(id, message.session, message.code);
      case "relayed": {
        const said = says.get(message.session);
        if (
          !said ||
          said.machine !== id ||
          message.upTo > said.upTo ||
          (said.cloud === null && !(await placed(at, message.session)))
        )
          return drop(at, message.type);
        return events().relayed(id, message.session, message.upTo);
      }
      case "pong":
        return;
    }
  }
  function receive(at: Attached, text: string): void {
    if (at.closed) return;
    at.stopSilence();
    at.stopSilence = timers.after(SILENCE_MS, () => end(at, REASONS.silent));
    const parsed = parseFromRunner(text);
    if (parsed.kind === "refused") {
      end(at, frameRefused(parsed.why));
      return;
    }
    const message = parsed.message;
    if (message.type === "hello") {
      if (at.saidHello) {
        end(at, REASONS.secondHello);
        return;
      }
      at.saidHello = true;
    } else if (!at.saidHello) {
      end(at, REASONS.helloFirst);
      return;
    }
    if (message.type === "pong") return;
    if (at.queued >= QUEUED_FRAMES || at.bytes + text.length > QUEUED_BYTES) {
      end(at, REASONS.flood);
      return;
    }
    at.queued++;
    at.bytes += text.length;
    at.queue = at.queue
      .then(() => (at.closed ? undefined : act(at, message)))
      .catch(() => {
        log(`runner ${at.machine.id}: handling a ${message.type} frame failed`);
        end(at, REASONS.failed);
      })
      .finally(() => {
        at.queued--;
        at.bytes -= text.length;
      });
  }
  return {
    attach(machine, link, valid) {
      const older = links.get(machine.id);
      const at: Attached = {
        machine,
        link,
        saidHello: false,
        welcomed: false,
        closed: false,
        queue: Promise.resolve(),
        queued: 0,
        bytes: 0,
        pending: new Map(),
        stopPing: timers.every(PING_MS, () => {
          send(at, { type: "ping" });
          valid?.().then(
            (ok) => {
              if (!ok) end(at, REASONS.unknown);
            },
            () => log(`runner ${machine.id}: checking the machine failed`),
          );
        }),
        stopSilence: timers.after(SILENCE_MS, () => end(at, REASONS.silent)),
      };
      links.set(machine.id, at);
      if (older) end(older, REASONS.replaced);
      return { message: (text) => receive(at, text), closed: () => end(at, null) };
    },
    online(person) {
      return [...links.values()]
        .filter((at) => at.welcomed && !at.closed && at.machine.person === person)
        .map((at) => at.machine);
    },
    start(machine, start) {
      const at = welcomed(machine);
      if (!at || at.pending.has(start.session) || at.pending.size >= PENDING_STARTS)
        return Promise.resolve({ kind: "lost" });
      return new Promise((answer) => {
        const cancel = timers.after(START_MS, () => {
          at.pending.delete(start.session);
          answer({ kind: "lost" });
        });
        at.pending.set(start.session, { start, answer, cancel });
        send(at, start);
      });
    },
    say(machine, session, upTo, text, cloud) {
      const at = welcomed(machine);
      if (!at || !send(at, { type: "say", session, upTo, text, cloud })) return false;
      remember(session, { machine, upTo, cloud });
      return true;
    },
    stop(machine, session) {
      const at = welcomed(machine);
      return at !== null && send(at, { type: "stop", session });
    },
  };
}
