import { encodeUtf8, parseThread, suppliedLines } from "#core";
import type { Placement, Placements } from "./placements.ts";
import type { Store } from "./ports.ts";
import type { RunnerHub } from "./runner-hub.ts";

const MESSAGE_LIMIT = 256 * 1024;
// Placements whose relay state is kept; a forgotten one sends again from `relayed`.
const KEPT = 4096;

export interface RelayDeps {
  readonly hub: RunnerHub;
  readonly placements: Placements;
  readonly store: (project: string) => Store;
  // The person of a registered machine, revoked or not; null when unknown.
  readonly personOf: (machine: string) => Promise<string | null>;
  readonly log: (line: string) => void;
}
// Each trigger runs the placement's one chain: it reads the stored thread and sends, in cursor
// order, every message past the last position sent that its owner wrote as a person.
export interface Relay {
  // After a write published a message in a work-item thread.
  afterPublish(project: string, thread: string): Promise<void>;
  // After the hub welcomed machine: its live placements, and every live cloud placement of its
  // person, sent again from `relayed`.
  resend(machine: string): Promise<void>;
  // After the runner answered a start: what was sent before it held the session is sent again.
  restart(project: string, session: string): Promise<void>;
  // The runner took no say at or past the declined one; the next trigger sends from `relayed`.
  declined(machine: string, session: string): Promise<void>;
  // After each reply frame of the session, blank or not: the runner has finished a turn.
  answered(machine: string, session: string): Promise<void>;
}
interface Chain {
  // The cursor of the last message sent; null to start from `relayed`.
  sent: number | null;
  queue: Promise<void>;
}
interface Outgoing {
  readonly cursor: number;
  readonly text: string;
}
// The messages of thread that its owner wrote as a person, by cursor; a message is the owner's
// when its writer is no session and its `by` is the owner, since an agent writing as a person is
// held and a person writes only as herself. Both hold only for a name in the project's people;
// any other `by` is a role anyone may write as.
async function ownersMessages(
  store: Store,
  thread: string,
  owner: string,
): Promise<readonly Outgoing[]> {
  const row = (await store.workThreads()).find((r) => r.id === thread);
  if (!row) return [];
  const [current] = await store.trees();
  if (!current.people.has(owner)) return [];
  const parsed = parseThread(`work thread ${thread}`, row.text, current.people, "work items");
  if (parsed.kind !== "thread") return [];
  return parsed.messages.flatMap((message, i) => {
    const cursor = row.cursors[i];
    if (cursor === undefined || message.by !== owner || (row.writers[i] ?? null) !== null)
      return [];
    const text = suppliedLines(message.text).join("\n");
    if (text.trim() === "") return [];
    const size = encodeUtf8(text).length;
    return [
      {
        cursor,
        text:
          size > MESSAGE_LIMIT
            ? `lodge left out a message of ${size} bytes, since a message sent to a session holds at most 256 KiB.`
            : text,
      },
    ];
  });
}
export function relaying(deps: RelayDeps): Relay {
  const chains = new Map<string, Chain>();
  function chainOf(project: string, session: string): Chain {
    const key = `${project}\n${session}`;
    let chain = chains.get(key);
    if (chain) {
      chains.delete(key);
    } else {
      chain = { sent: null, queue: Promise.resolve() };
      if (chains.size >= KEPT) chains.delete(chains.keys().next().value as string);
    }
    chains.set(key, chain);
    return chain;
  }
  // The machine to send through: a local session's own; for a cloud session the starting machine
  // when it is online with `cloud`, else any online machine of the owner's with `cloud`.
  function route(placement: Placement, owner: string): string | null {
    if (placement.kind !== "cloud") return placement.machine;
    const online = deps.hub.online(owner).filter((m) => m.agents.cloud !== undefined);
    return (online.find((m) => m.id === placement.machine) ?? online[0])?.id ?? null;
  }
  async function pass(project: string, session: string, chain: Chain): Promise<void> {
    const placement = await deps.placements.ofSession(project, session);
    if (!placement?.live) {
      chains.delete(`${project}\n${session}`);
      return;
    }
    const owner = await deps.personOf(placement.machine);
    if (owner === null) return;
    const after = Math.max(chain.sent ?? placement.relayed, placement.relayed);
    const messages = await ownersMessages(deps.store(project), placement.thread, owner);
    for (const { cursor, text } of messages) {
      if (cursor <= after) continue;
      const machine = route(placement, owner);
      if (machine === null || !deps.hub.say(machine, session, cursor, text, placement.cloud))
        return;
      chain.sent = cursor;
    }
  }
  function trigger(project: string, session: string, fromRelayed = false): Promise<void> {
    const chain = chainOf(project, session);
    const run = async () => {
      if (fromRelayed) chain.sent = null;
      try {
        await pass(project, session, chain);
      } catch {
        deps.log(`relaying to ${session} failed`);
      }
    };
    chain.queue = chain.queue.then(run, run);
    return chain.queue;
  }
  // The placement of session that machine runs or routes, local or cloud.
  async function routed(machine: string, session: string) {
    return (
      (await deps.placements.onMachine(machine, session)) ??
      (await deps.placements.liveCloud()).find((l) => l.placement.session === session)
    );
  }
  async function quietly(work: () => Promise<void>, session: string): Promise<void> {
    try {
      await work();
    } catch {
      deps.log(`relaying to ${session} failed`);
    }
  }
  return {
    async afterPublish(project, thread) {
      await quietly(async () => {
        const placement = await deps.placements.ofThread(project, thread);
        if (placement) await trigger(project, placement.session);
      }, thread);
    },
    async resend(machine) {
      await quietly(async () => {
        const owner = await deps.personOf(machine);
        const local = await deps.placements.liveOn(machine);
        const cloud =
          owner === null
            ? []
            : await Promise.all(
                (await deps.placements.liveCloud()).map(async (l) =>
                  (await deps.personOf(l.placement.machine)) === owner ? [l] : [],
                ),
              );
        const all = new Map(
          [...local, ...cloud.flat()].map((l) => [`${l.project}\n${l.placement.session}`, l]),
        );
        for (const { project, placement } of all.values())
          await trigger(project, placement.session, true);
      }, machine);
    },
    restart(project, session) {
      return trigger(project, session, true);
    },
    async declined(machine, session) {
      await quietly(async () => {
        const found = await routed(machine, session);
        const chain = found ? chains.get(`${found.project}\n${session}`) : undefined;
        if (chain)
          chain.queue = chain.queue.then(() => {
            chain.sent = null;
          });
      }, session);
    },
    async answered(machine, session) {
      await quietly(async () => {
        const found = await routed(machine, session);
        if (found) await trigger(found.project, session);
      }, session);
    },
  };
}
