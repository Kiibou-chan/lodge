import { expect, test } from "bun:test";
import type { ActStamp } from "#app";
import { rebuild, SqliteStore, stampAct } from "#store";
import { events, setup } from "./support.ts";

const AT = "2026-11-28T09:30:00+01:00";
const ACT = {
  kind: "act",
  project: "storage",
  act: "go",
  person: "author",
  task: "k-plan00",
  words: "go ahead",
  where: "chat",
  when: null,
  payload: {},
};
async function heldAct() {
  const context = await setup();
  const seq = await context.database.db.transaction().execute(async (tx) => {
    const row = await tx
      .insertInto("events")
      .values({
        project: "storage",
        kind: "act-held",
        path: null,
        body: new TextEncoder().encode(JSON.stringify(ACT)),
        message: null,
        actor: "agent builder",
        at: AT,
      })
      .returning("seq")
      .executeTakeFirstOrThrow();
    return row.seq;
  });
  await rebuild(context.database);
  return { ...context, seq };
}
async function rows(context: Awaited<ReturnType<typeof heldAct>>) {
  return context.database.db.selectFrom("held").select(["seq", "state"]).execute();
}
async function head(context: Awaited<ReturnType<typeof heldAct>>) {
  return (await context.database.db.selectFrom("heads").select("rev").executeTakeFirstOrThrow())
    .rev;
}
function stamp(seq: number, event: ActStamp["event"], from: ActStamp["from"]): ActStamp {
  return { seq, event, from, by: event === "act-applied" ? "agent" : "person" };
}

test("act_held_replays_as_an_open_row", async () => {
  const context = await heldAct();
  expect(await rows(context)).toEqual([{ seq: context.seq, state: "open" }]);
});
test("a_stamp_from_the_wrong_state_writes_nothing", async () => {
  const context = await heldAct();
  const write = (s: ActStamp) =>
    context.database.db
      .transaction()
      .execute((tx) => stampAct(tx, "storage", "author", AT, s, null));
  expect(await write(stamp(context.seq, "act-applied", "open"))).toBe("done");
  const after = (await events(context.database)).length;
  expect(await write(stamp(context.seq, "act-applied", "open"))).toBe("already");
  expect(await write(stamp(context.seq, "act-declined", "open"))).toBe("already");
  expect(await write(stamp(context.seq + 1, "act-approved", "flagged"))).toBe("already");
  expect((await events(context.database)).length).toBe(after);
  expect(await rows(context)).toEqual([{ seq: context.seq, state: "flagged" }]);
  expect(await write(stamp(context.seq, "act-reversed", "flagged"))).toBe("done");
  expect(await rows(context)).toEqual([{ seq: context.seq, state: "reversed" }]);
});
test("act_events_leave_the_head_alone", async () => {
  const context = await heldAct();
  const before = await head(context);
  await context.store.mark(stamp(context.seq, "act-applied", "open"), null);
  await context.store.mark(stamp(context.seq, "act-approved", "flagged"), "confirmed");
  expect(await head(context)).toBe(before);
  expect(await rows(context)).toEqual([{ seq: context.seq, state: "approved" }]);
});
test("a_mark_is_written_by_the_stores_actor_with_its_reason_and_replays", async () => {
  const context = await heldAct();
  const store = new SqliteStore(context.database, "storage", "author", context.clock);
  expect(await store.mark(stamp(context.seq, "act-declined", "open"), "not now")).toBe("done");
  expect(await store.mark(stamp(context.seq, "act-declined", "open"), "not now")).toBe("already");
  const last = (await events(context.database)).at(-1);
  expect(last?.kind).toBe("act-declined");
  expect(last?.actor).toBe("author");
  expect(JSON.parse(new TextDecoder().decode(last?.body))).toEqual({
    held: context.seq,
    from: "open",
    by: "person",
    reason: "not now",
  });
  await rebuild(context.database);
  expect(await rows(context)).toEqual([{ seq: context.seq, state: "declined" }]);
});
