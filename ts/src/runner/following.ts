import { type FromRunner, replyBody, type Timers } from "#core";
import { boundReason } from "./frames.ts";
import { endLine } from "./log.ts";
import type { LiveSession, Sessions } from "./sessions.ts";

// How long a session's last replies may still arrive after its process exits.
const DRAIN = 1_000;

export const errorName = (error: unknown): string =>
  error instanceof Error ? error.name : "unknown";

// The runner's hold on its local sessions' processes: their replies, their end, and their groups.
export interface Following {
  // Sends the session's replies and its exit; the following lasts until its group is empty or
  // has had SIGKILL.
  follow(entry: LiveSession): void;
  // Ends the session's process group; no say reaches the session after this. Resolves once the
  // group is empty or has had SIGKILL.
  halt(entry: LiveSession): Promise<void>;
  // Halts every session and resolves once every group followed is empty or has had SIGKILL.
  haltAll(): Promise<void>;
}
export function following(deps: {
  readonly sessions: Sessions;
  readonly timers: Timers;
  readonly log: (line: string) => void;
  // Sends on the welcomed link; false without one.
  readonly send: (message: FromRunner) => boolean;
}): Following {
  const { sessions, timers, log, send } = deps;
  const followed = new Set<Promise<void>>();
  const halt = (entry: LiveSession): Promise<void> => {
    sessions.ending(entry.session);
    return entry.agent.stop().catch((error: unknown) => {
      log(`stop of ${entry.session} failed: ${errorName(error)}`);
    });
  };
  const follow = async (entry: LiveSession): Promise<void> => {
    const { session, task, agent } = entry;
    const pumped = (async () => {
      for await (const text of agent.replies()) {
        sessions.replied(session);
        if (!send({ type: "reply", session, text: replyBody(text) }))
          log(`reply of ${session} not sent: no link`);
      }
    })().catch((error: unknown) => {
      log(`replies of ${session} failed: ${errorName(error)}`);
    });
    const code = await agent.exited.catch((error: unknown) => {
      log(`session ${session} failed: ${errorName(error)}`);
      return null;
    });
    sessions.ending(session);
    const told = agent.reason().catch(() => null);
    await new Promise<void>((resolve) => {
      const cancel = timers.after(DRAIN, resolve);
      void Promise.all([pumped, told]).finally(() => {
        cancel();
        resolve();
      });
    });
    // The reason if it came within the drain: a settled promise wins a race against a value.
    const reason = await Promise.race([told, null]);
    sessions.remove(session);
    log(endLine(session, task, code, reason));
    send({ type: "exited", session, code, reason: boundReason(reason) });
    // Members may outlive the main process.
    await halt(entry);
  };
  return {
    follow(entry) {
      const each = follow(entry).catch((error: unknown) => {
        log(`following ${entry.session} failed: ${errorName(error)}`);
      });
      followed.add(each);
      void each.finally(() => followed.delete(each));
    },
    halt,
    async haltAll() {
      const halted = Promise.all(sessions.all().map(halt));
      while (followed.size > 0) await Promise.all([...followed]);
      await halted;
    },
  };
}
