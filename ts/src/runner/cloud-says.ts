import { CLOUD_ARGUMENT_LIMIT, encodeUtf8, type FromRunner, type ToRunner } from "#core";
import { errorName } from "./following.ts";
import { followUpLine, sessionEnv } from "./local-agent.ts";
import { type DaemonDeps, followUpRun } from "./start.ts";

type Say = Extract<ToRunner, { type: "say" }> & { readonly cloud: string };
// The says a cloud session may have waiting, the one being sent among them.
const WAITING_SAYS = 8;
// Cloud sessions whose positions are kept; a forgotten one may be sent a say again.
const KEPT = 256;

interface Said {
  // The position of the last say the cloud queued.
  upTo: number;
  // The position of the last say taken to be sent.
  taken: number;
  waiting: number;
  // The position of the first say declined, until it is sent.
  missed: number | null;
  queue: Promise<void>;
}
function fitted(session: string, text: string): string {
  const line = followUpLine(session);
  if (encodeUtf8(`${line}\n${text}`).length <= CLOUD_ARGUMENT_LIMIT) return `${line}\n${text}`;
  return `${line}\nlodge left out a message of ${encodeUtf8(text).length} bytes, since a message sent to a cloud session holds at most 120 KiB.`;
}
// Follow-ups to cloud sessions, one at a time per session and in position order; each say is
// answered `relayed` once the cloud queued it, or `declined`, and none while the runner stops.
export function cloudSays(
  deps: DaemonDeps,
  send: (message: FromRunner) => boolean,
): { say(message: Say): void; stop(): Promise<void> } {
  const { log } = deps;
  const stopping = new AbortController();
  const said = new Map<string, Said>();
  const of = (session: string): Said => {
    let entry = said.get(session);
    if (entry) return entry;
    entry = { upTo: -1, taken: -1, waiting: 0, missed: null, queue: Promise.resolve() };
    if (said.size >= KEPT)
      for (const [key, old] of said)
        if (old.waiting === 0) {
          said.delete(key);
          break;
        }
    said.set(session, entry);
    return entry;
  };
  const declined = (entry: Said, session: string, upTo: number): void => {
    entry.missed = Math.min(entry.missed ?? upTo, upTo);
    entry.taken = Math.min(entry.taken, upTo - 1);
    send({ type: "declined", session, upTo });
  };
  async function deliver(entry: Said, message: Say): Promise<void> {
    const { session, upTo } = message;
    const run = followUpRun(deps);
    if (stopping.signal.aborted) return;
    if (run === null || (entry.missed !== null && upTo > entry.missed)) {
      declined(entry, session, upTo);
      return;
    }
    const call = {
      ...run,
      spawner: deps.spawner,
      timers: deps.timers,
      signal: stopping.signal,
      env: sessionEnv(deps.env, session, null),
    };
    let queued = false;
    try {
      queued =
        (await deps.cloud?.followUp(call, message.cloud, fitted(session, message.text))) ?? false;
    } catch (error) {
      log(`follow-up to ${session} failed: ${errorName(error)}`);
    }
    if (stopping.signal.aborted) return;
    if (!queued) {
      declined(entry, session, upTo);
      return;
    }
    if (entry.missed === upTo) entry.missed = null;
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
      if (upTo <= entry.upTo) {
        send({ type: "relayed", session, upTo: entry.upTo });
        return;
      }
      if (upTo <= entry.taken) return;
      if (entry.waiting >= WAITING_SAYS) {
        declined(entry, session, upTo);
        return;
      }
      entry.taken = Math.max(entry.taken, upTo);
      entry.waiting++;
      entry.queue = entry.queue
        .then(() => deliver(entry, message))
        .finally(() => {
          entry.waiting--;
        });
    },
    async stop() {
      stopping.abort();
      await Promise.all([...said.values()].map((entry) => entry.queue));
    },
  };
}
