import type { StartAnswer } from "#app";
import type { FromRunner, Start, Timers } from "#core";

const START_MS = 90_000;
const PENDING_STARTS = 64;

interface Pending {
  readonly start: Start;
  readonly answer: (answer: StartAnswer) => void;
  readonly cancel: () => void;
}
// What one link holds of its starts.
export interface LinkStarts {
  readonly closed: boolean;
  // The local sessions the runner holds: those the welcome kept, then each started and not yet exited.
  readonly live: Set<string>;
  readonly pending: Map<string, Pending>;
}
export function newStarts(): Pick<LinkStarts, "live" | "pending"> {
  return { live: new Set(), pending: new Map() };
}
// Answers every pending start of the link as lost.
export function loseStarts(at: LinkStarts): void {
  for (const pending of at.pending.values()) {
    pending.cancel();
    pending.answer({ kind: "lost" });
  }
  at.pending.clear();
}
// Sends start on the link and answers as the runner does, or lost after START_MS; send answers
// false when the frame was not sent.
export function askStart(
  at: LinkStarts,
  start: Start,
  timers: Timers,
  send: () => boolean,
): Promise<StartAnswer> {
  if (at.pending.has(start.session) || at.pending.size >= PENDING_STARTS)
    return Promise.resolve({ kind: "lost" });
  return new Promise((answer) => {
    const cancel = timers.after(START_MS, () => {
      at.pending.delete(start.session);
      answer({ kind: "lost" });
    });
    at.pending.set(start.session, { start, answer, cancel });
    if (send() || at.closed) return;
    at.pending.delete(start.session);
    cancel();
    answer({ kind: "refused", reason: "brief-too-long" });
  });
}
// Answers the pending start the frame names; a frame that fits none is dropped, and a local
// session started after the server gave up its start is stopped.
export function settle(
  at: LinkStarts,
  message: FromRunner & { type: "started" | "refused" },
  drop: () => void,
  stop: (session: string) => void,
): void {
  const pending = at.pending.get(message.session);
  const fits =
    pending !== undefined &&
    (message.type === "refused" ||
      (pending.start.agent === "cloud"
        ? message.cloud !== null && message.mode === ""
        : message.cloud === null && message.mode === pending.start.mode));
  if (!pending || !fits) {
    drop();
    // A local start answered after the server gave it up runs on unplaced, as one missing from
    // the welcome would; the runner stops it.
    if (
      !pending &&
      message.type === "started" &&
      message.cloud === null &&
      !at.live.has(message.session)
    )
      stop(message.session);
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
