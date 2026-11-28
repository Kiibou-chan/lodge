import type { HubEvents, OnlineMachine, RunnerHub, StartAnswer } from "#app";
import {
  encodeUtf8,
  FRAME_LIMIT,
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
  // After the proofs; closes an older link of the machine, and says so in `replaced`.
  // `valid` is asked at every ping.
  attach(
    machine: OnlineMachine,
    link: Link,
    valid?: () => Promise<boolean>,
  ): LinkEvents & { readonly replaced: boolean };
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
// After a failed frame is logged, further failures of the link are only counted for this long.
const QUIET_MS = 60_000;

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
  readonly machine: OnlineMachine;
  readonly link: Link;
  saidHello: boolean;
  welcomed: boolean;
  closed: boolean;
  // The local sessions the runner holds: those the welcome kept, then each started and not yet exited.
  readonly live: Set<string>;
  queue: Promise<void>;
  queued: number;
  bytes: number;
  readonly pending: Map<string, Pending>;
  readonly stopPing: () => void;
  stopSilence: () => void;
  // Failed frames not yet logged, and the end of the quiet time; null when not quiet.
  failed: number;
  stopQuiet: (() => void) | null;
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
    at.stopQuiet?.();
    if (at.failed > 0) log(`runner ${at.machine.id}: ${at.failed} more frames failed`);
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
  // false when closed, or when the frame is over FRAME_LIMIT and so not sent.
  function send(at: Attached, message: ToRunner): boolean {
    if (at.closed) return false;
    const text = frame(message);
    // UTF-8 takes at most three bytes for each UTF-16 unit.
    if (text.length > FRAME_LIMIT / 3 && encodeUtf8(text).length > FRAME_LIMIT) {
      log(`runner ${at.machine.id}: a ${message.type} frame over 2 MiB was not sent`);
      return false;
    }
    if (at.link.send(text)) return true;
    end(at, REASONS.notReading);
    return false;
  }
  function failed(at: Attached, type: string): void {
    if (at.stopQuiet) {
      at.failed++;
      return;
    }
    log(`runner ${at.machine.id}: handling a ${type} frame failed`);
    at.stopQuiet = timers.after(QUIET_MS, () => {
      at.stopQuiet = null;
      if (at.failed > 0) log(`runner ${at.machine.id}: ${at.failed} more frames failed`);
      at.failed = 0;
    });
  }
  function welcomed(machine: string): Attached | null {
    const at = links.get(machine);
    return at?.welcomed && !at.closed ? at : null;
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
      // A local start answered after the server gave it up runs on unplaced, as one missing from
      // the welcome would; the runner stops it.
      if (
        !pending &&
        message.type === "started" &&
        message.cloud === null &&
        !at.live.has(message.session)
      )
        send(at, { type: "stop", session: message.session });
      return;
    }
    at.pending.delete(message.session);
    pending.cancel();
    if (message.type === "refused") {
      pending.answer({ kind: "refused", reason: message.reason });
      return;
    }
    if (message.cloud === null) at.live.add(message.session);
    pending.answer({ kind: "started", mode: message.mode, cloud: message.cloud });
  }
  async function act(at: Attached, message: FromRunner): Promise<void> {
    const id = at.machine.id;
    switch (message.type) {
      case "hello": {
        const live = await events().welcome(id, message.live);
        if (at.closed || !send(at, { type: "welcome", machine: id, live })) return;
        for (const session of live) at.live.add(session);
        at.welcomed = true;
        Promise.resolve()
          .then(() => events().welcomed?.(id))
          .catch(() => log(`runner ${id}: resending after the welcome failed`));
        return;
      }
      case "started":
      case "refused":
        return settle(at, message);
      // Dispatch decides by machine and session, live or ended: a reply is written until `exited`.
      case "reply":
        return events().reply(id, message.session, message.text);
      case "exited":
        if (says.get(message.session)?.machine === id) says.delete(message.session);
        at.live.delete(message.session);
        return events().exited(id, message.session, message.code, message.reason);
      case "relayed":
      case "declined": {
        const said = says.get(message.session);
        if (
          !said ||
          said.machine !== id ||
          message.upTo > said.upTo ||
          (said.cloud === null && !(await events().placedOn(id, message.session)))
        )
          return drop(at, message.type);
        return events()[message.type](id, message.session, message.upTo);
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
        if (message.type !== "hello") return failed(at, message.type);
        log(`runner ${at.machine.id}: handling a hello frame failed`);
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
        live: new Set(),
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
        failed: 0,
        stopQuiet: null,
      };
      links.set(machine.id, at);
      const replaced = older !== undefined && !older.closed;
      if (older) end(older, REASONS.replaced);
      if (replaced) log(`runner ${machine.id}: a second link replaced the first`);
      return { message: (text) => receive(at, text), closed: () => end(at, null), replaced };
    },
    online(person) {
      return [...links.values()]
        .filter((at) => at.welcomed && !at.closed && at.machine.person === person)
        .map((at) => ({ ...at.machine, live: at.live.size }));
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
        if (send(at, start) || at.closed) return;
        at.pending.delete(start.session);
        cancel();
        answer({ kind: "refused", reason: "brief-too-long" });
      });
    },
    say(machine, session, upTo, text, cloud) {
      const at = welcomed(machine);
      if (!at || !send(at, { type: "say", session, upTo, text, cloud })) return false;
      says.delete(session);
      says.set(session, { machine, upTo, cloud });
      if (says.size > SAYS) says.delete(says.keys().next().value as string);
      return true;
    },
    stop(machine, session) {
      const at = welcomed(machine);
      return at !== null && send(at, { type: "stop", session });
    },
  };
}
