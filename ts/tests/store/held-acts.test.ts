import { expect, test } from "bun:test";
import { type ActStamp, coreSettings, type HeldAct, Lodge, LodgeError, person } from "#app";
import { rebuild, SqliteStore } from "#store";
import { CountingIds } from "../app/fakes.ts";
import { raises } from "../app/support.ts";
import { setup } from "./support.ts";

const ACT: HeldAct = {
  kind: "act",
  project: "storage",
  act: "go",
  person: "author",
  by: "agent builder",
  task: "k-plan00",
  words: "Go ahead.",
  where: "chat",
  when: null,
  payload: { to: "review" },
};
const EFFECT = { before: "build", after: "review" };
async function stores() {
  const context = await setup();
  const agentStore = new SqliteStore(context.database, "storage", "agent builder", context.clock);
  const head = async () =>
    (await context.database.db.selectFrom("heads").select("rev").executeTakeFirstOrThrow()).rev;
  return { ...context, agentStore, head };
}
const stamp = (seq: number, event: ActStamp["event"], from: ActStamp["from"]): ActStamp => ({
  seq,
  event,
  from,
  by: event === "act-applied" ? "agent" : "person",
});

test("a_relayed_go_and_its_confirm_leave_the_head_alone", async () => {
  const { store, agentStore, head } = await stores();
  const before = await head();
  const seq = await agentStore.hold(ACT);
  await agentStore.mark({ ...stamp(seq, "act-applied", "open"), effect: EFFECT }, null);
  expect((await store.held()).map((h) => h.state)).toEqual(["flagged"]);
  await store.mark(stamp(seq, "act-approved", "flagged"), null);
  expect(await head()).toBe(before);
  expect(await store.held()).toEqual([]);
});
test("a_held_row_stored_before_p1_replays_open", async () => {
  const { database, store } = await stores();
  await database.db
    .insertInto("events")
    .values({
      project: "storage",
      kind: "held",
      path: null,
      body: new TextEncoder().encode(
        JSON.stringify({
          kind: "add",
          person: "author",
          by: "agent builder",
          drafts: [],
          attachments: [],
          importing: false,
        }),
      ),
      message: null,
      actor: "agent builder",
      at: "2026-11-28T09:30:00+01:00",
    })
    .execute();
  await rebuild(database);
  expect((await store.held()).map((h) => [h.kind, h.state])).toEqual([["add", "open"]]);
});
test("an_applied_effect_is_kept_on_the_row_and_replays", async () => {
  const { database, store, agentStore } = await stores();
  const seq = await agentStore.hold(ACT);
  await agentStore.mark({ ...stamp(seq, "act-applied", "open"), effect: EFFECT }, null);
  const [row] = await store.held();
  expect(row).toMatchObject({ kind: "act", by: "agent builder", effect: EFFECT });
  await rebuild(database);
  expect((await store.held())[0]).toEqual(row);
});
test("held_counts_keep_a_held_wait_and_a_flagged_confirm_apart", async () => {
  const { store, agentStore, clock } = await stores();
  const declined = await agentStore.hold(ACT);
  await clock.sleep(600);
  await store.mark(stamp(declined, "act-declined", "open"), "Not yet.");
  const confirmed = await agentStore.hold(ACT);
  await agentStore.mark({ ...stamp(confirmed, "act-applied", "open"), effect: EFFECT }, null);
  await clock.sleep(300);
  await store.mark(stamp(confirmed, "act-approved", "flagged"), null);
  const failed = await agentStore.hold(ACT);
  await agentStore.mark(
    { ...stamp(failed, "act-declined", "open"), by: "agent" },
    "could not apply: moved",
  );
  await agentStore.hold(ACT);
  const lodge = new Lodge(store, clock, new CountingIds(), coreSettings({}), person("author"));
  expect(await lodge.heldCounts()).toEqual([
    {
      act: "go",
      waiting: 1,
      settled: 1,
      waitedMinutes: 10,
      flagged: 0,
      confirmed: 1,
      reversed: 0,
      minutesToConfirm: 5,
    },
  ]);
});
test("a_store_decline_of_an_act_row_writes_nothing", async () => {
  const { store, agentStore } = await stores();
  const seq = await agentStore.hold(ACT);
  await raises(store.decline(seq, "no"), LodgeError, "settled by its own events");
  expect((await store.held()).map((h) => h.state)).toEqual(["open"]);
});
