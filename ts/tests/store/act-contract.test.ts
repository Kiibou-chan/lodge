import { expect, test } from "bun:test";
import { type ActStamp, type HeldAct, LodgeError, type Store } from "#app";
import { MemoryStore } from "../app/fakes.ts";
import { raises } from "../app/support.ts";
import { setup } from "./support.ts";

const ACT: HeldAct = {
  kind: "act",
  project: "storage",
  act: "go",
  person: "author",
  by: "agent builder (session r-aaaaaa)",
  task: "k-plan00",
  words: "Go ahead.",
  where: "chat",
  when: null,
  payload: { to: "review" },
};
const stamp = (
  seq: number,
  event: ActStamp["event"],
  from: ActStamp["from"],
  by: ActStamp["by"],
): ActStamp => ({ seq, event, from, by });
const STORES: readonly (readonly [string, () => Promise<{ store: Store; head(): unknown }>])[] = [
  [
    "memory",
    async () => {
      const store = new MemoryStore();
      return { store, head: () => store.rev };
    },
  ],
  [
    "sqlite",
    async () => {
      const { database, store } = await setup();
      const head = async () =>
        (await database.db.selectFrom("heads").select("rev").executeTakeFirstOrThrow()).rev;
      return { store, head };
    },
  ],
];

for (const [name, make] of STORES)
  test(`the_${name}_store_keeps_an_acts_moments`, async () => {
    const { store, head } = await make();
    const confirmed = await store.hold(ACT),
      failed = await store.hold(ACT),
      waiting = await store.hold(ACT);
    const before = await head();
    const effect = { before: "build", after: "review" };
    await store.mark({ ...stamp(confirmed, "act-applied", "open", "agent"), effect }, null);
    expect(await store.mark(stamp(confirmed, "act-declined", "open", "agent"), null)).toBe(
      "already",
    );
    await store.mark(stamp(confirmed, "act-approved", "flagged", "person"), null);
    await store.mark(stamp(failed, "act-declined", "open", "agent"), "could not apply");
    expect(await head()).toBe(before);
    await raises(store.decline(waiting, "no"), LodgeError, "settled by its own events");
    const history = (await store.actHistory()).map((a) => ({
      seq: a.seq,
      state: a.state,
      applied: a.applied !== null,
      settled: a.settled?.by ?? null,
    }));
    expect(history).toEqual([
      { seq: confirmed, state: "approved", applied: true, settled: "person" },
      { seq: failed, state: "declined", applied: false, settled: "agent" },
      { seq: waiting, state: "open", applied: false, settled: null },
    ]);
    expect((await store.held()).map((h) => [h.seq, h.state])).toEqual([[waiting, "open"]]);
  });
