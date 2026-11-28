import type { HubEvents, OnlineMachine, RunnerHub } from "#app";
import {
  encodeUtf8,
  FRAME_LIMIT,
  type FromRunner,
  frame,
  type Link,
  type LinkEvents,
  parseFromRunner,
  type Timers,
  type ToRunner,
} from "#core";
import { closeLink, frameRefused, type LinkClose, REASONS } from "./runner-close.ts";
import { askStart, type LinkStarts, loseStarts, newStarts, settle } from "./runner-starts.ts";

export interface Hub extends RunnerHub {
  // After the proofs; closes an older link of the machine, and says so in `replaced`.
  // `valid` is asked at every ping.
  attach(
    machine: OnlineMachine,
    link: Link,
    valid?: () => Promise<boolean>,
  ): LinkEvents & { readonly replaced: boolean };
  // Closes the machine's link as an unknown machine's, which the runner takes as final.
  revoke(machine: string): void;
}
const PING_MS = 30_000;
const SILENCE_MS = 90_000;
// Frames received and not yet handled, per link, and their total size.
const QUEUED_FRAMES = 64;
const QUEUED_BYTES = 8 * 1024 * 1024;
// Sessions whose last `say` is remembered, across all machines.
const SAYS = 4096;
// After a failed frame is logged, further failures of the link are only counted for this long.
const QUIET_MS = 60_000;

interface Said {
  readonly machine: string;
  readonly upTo: number;
  readonly cloud: string | null;
}
interface Attached extends LinkStarts {
  readonly machine: OnlineMachine;
  readonly link: Link;
  saidHello: boolean;
  welcomed: boolean;
  closed: boolean;
  queue: Promise<void>;
  queued: number;
  bytes: number;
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
    loseStarts(at);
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
  function answered(at: Attached, message: FromRunner & { type: "started" | "refused" }): void {
    settle(
      at,
      message,
      () => drop(at, message.type),
      (session) => send(at, { type: "stop", session }),
    );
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
        return answered(at, message);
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
    // A start's answer settles beside the queue, since a frame in the queue may wait for it.
    if ((message.type === "started" || message.type === "refused") && at.welcomed) {
      answered(at, message);
      return;
    }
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
        ...newStarts(),
        queue: Promise.resolve(),
        queued: 0,
        bytes: 0,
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
    revoke(machine) {
      const at = links.get(machine);
      if (at) end(at, REASONS.unknown);
    },
    online(person) {
      return [...links.values()]
        .filter((at) => at.welcomed && !at.closed && at.machine.person === person)
        .map((at) => ({ ...at.machine, live: at.live.size }));
    },
    start(machine, start) {
      const at = welcomed(machine);
      if (!at) return Promise.resolve({ kind: "lost" });
      return askStart(at, start, timers, () => send(at, start));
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
