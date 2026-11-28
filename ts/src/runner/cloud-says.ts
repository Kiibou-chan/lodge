import {
  CLOUD_ARGUMENT_LIMIT,
  encodeUtf8,
  type FromRunner,
  leftOutMessage,
  type ToRunner,
} from "#core";
import { errorName } from "./following.ts";
import { agentEnv, followUpLine } from "./local-agent.ts";
import { type DaemonDeps, followUpRun } from "./start.ts";

type Say = Extract<ToRunner, { type: "say" }> & { readonly cloud: string };
// The says a cloud session may have waiting, the one being sent among them.
const WAITING_SAYS = 8;
// Cloud sessions whose positions are kept; a forgotten one may be sent a say again.
const KEPT = 256;
// The wait before a failed follow-up's one retry.
const RETRY_AFTER = 10_000;

interface Said {
  // The position of the last say the cloud queued.
  upTo: number;
  // The position of the last say taken to be sent.
  taken: number;
  waiting: number;
  // The positions declined and not yet sent, in order.
  missed: number[];
  queue: Promise<void>;
}
function fitted(session: string, text: string): string {
  const line = followUpLine(session);
  if (encodeUtf8(`${line}\n${text}`).length <= CLOUD_ARGUMENT_LIMIT) return `${line}\n${text}`;
  const size = encodeUtf8(text).length;
  return `${line}\n${leftOutMessage(size, "a cloud session", CLOUD_ARGUMENT_LIMIT)}`;
}
// Follow-ups to cloud sessions, one at a time per session and in position order, at most `bound`
// running on the runner; each say is answered `relayed` once the cloud queued it, or `declined`,
// and none while the runner stops. No say is answered `relayed` past one declined and not sent.
export function cloudSays(
  deps: DaemonDeps,
  send: (message: FromRunner) => boolean,
  bound: number,
): { say(message: Say): void; stop(): Promise<void> } {
  const { log, timers } = deps;
  const stopping = new AbortController();
  // Least recently used first.
  const said = new Map<string, Said>();
  let running = 0;
  // The session's entry, made most recently used; null when every kept one is still needed.
  const of = (session: string): Said | null => {
    const known = said.get(session);
    if (known) {
      said.delete(session);
      said.set(session, known);
      return known;
    }
    if (said.size >= KEPT) {
      const idle = [...said].find(([, old]) => old.waiting === 0 && old.missed.length === 0);
      if (!idle) return null;
      said.delete(idle[0]);
    }
    const entry: Said = { upTo: -1, taken: -1, waiting: 0, missed: [], queue: Promise.resolve() };
    said.set(session, entry);
    return entry;
  };
  const declined = (entry: Said, session: string, upTo: number): void => {
    if (!entry.missed.includes(upTo)) entry.missed = [...entry.missed, upTo].sort((a, b) => a - b);
    entry.taken = Math.min(entry.taken, (entry.missed[0] as number) - 1);
    send({ type: "declined", session, upTo });
  };
  const behind = (entry: Said, upTo: number): boolean => (entry.missed[0] ?? upTo) < upTo;
  // Resolves after the back-off, or at once when the runner stops.
  const backOff = (): Promise<void> =>
    new Promise((resolve) => {
      const done = (): void => {
        cancel();
        resolve();
      };
      const cancel = timers.after(RETRY_AFTER, () => {
        stopping.signal.removeEventListener("abort", done);
        resolve();
      });
      stopping.signal.addEventListener("abort", done, { once: true });
    });
  async function attempt(message: Say): Promise<boolean> {
    const run = followUpRun(deps);
    if (run === null) return false;
    const { session } = message;
    const call = { ...run, spawner: deps.spawner, timers, signal: stopping.signal };
    try {
      const text = fitted(session, message.text);
      const queued = await deps.cloud?.followUp(
        { ...call, env: agentEnv(deps.env) },
        message.cloud,
        text,
      );
      return queued ?? false;
    } catch (error) {
      log(`follow-up to ${session} failed: ${errorName(error)}`);
      return false;
    }
  }
  async function deliver(entry: Said, message: Say): Promise<void> {
    const { session, upTo } = message;
    if (stopping.signal.aborted) return;
    if (behind(entry, upTo)) {
      declined(entry, session, upTo);
      return;
    }
    let queued = await attempt(message);
    if (!queued && !stopping.signal.aborted) {
      await backOff();
      if (!stopping.signal.aborted) queued = await attempt(message);
    }
    if (stopping.signal.aborted) return;
    if (!queued || behind(entry, upTo)) {
      declined(entry, session, upTo);
      return;
    }
    entry.missed = entry.missed.filter((position) => position !== upTo);
    entry.upTo = Math.max(entry.upTo, upTo);
    send({ type: "relayed", session, upTo });
  }
  return {
    say(message) {
      const { session, upTo } = message;
      if (stopping.signal.aborted) return;
      if (followUpRun(deps) === null) {
        log(`say for ${session} declined: cloud is off here`);
        send({ type: "declined", session, upTo });
        return;
      }
      const entry = of(session);
      if (entry === null) {
        log(`say for ${session} declined: ${KEPT} cloud sessions are busy`);
        send({ type: "declined", session, upTo });
        return;
      }
      if (upTo <= entry.upTo) {
        send({ type: "relayed", session, upTo: entry.upTo });
        return;
      }
      if (upTo <= entry.taken) return;
      if (entry.waiting >= WAITING_SAYS || (entry.waiting === 0 && running >= bound)) {
        declined(entry, session, upTo);
        return;
      }
      entry.taken = Math.max(entry.taken, upTo);
      if (entry.waiting++ === 0) running++;
      entry.queue = entry.queue
        .then(() => deliver(entry, message))
        .finally(() => {
          if (--entry.waiting === 0) running--;
        });
    },
    async stop() {
      stopping.abort();
      await Promise.all([...said.values()].map((entry) => entry.queue));
    },
  };
}
