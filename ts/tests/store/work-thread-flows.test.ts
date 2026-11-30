import { expect, test } from "bun:test";
import { type Actor, agent, Forbidden, Lodge, person, Role } from "#app";
import { coreSettings, Raises, ThreadState } from "#core";
import { type LodgeDatabase, rebuild, SqliteStore } from "#store";
import { CountingIds } from "../app/fakes.ts";
import { storedMessage } from "../app/stored-message.ts";
import { setup } from "./support.ts";

class TaskStore extends SqliteStore {
  race: (() => Promise<void>) | null = null;
  override async workItem(id: string) {
    return id === "k-aaaaaa"
      ? { id, title: "A task", parent: null, creator: null, step: null }
      : null;
  }
  override async workThreads(about?: string) {
    const read = await super.workThreads(about);
    const r = this.race;
    this.race = null;
    if (r) await r();
    return read;
  }
}
async function world(name = "storage") {
  const { database, clock, projects } = await setup(name, "ada");
  const as = (actor: Actor) =>
    new Lodge(
      new TaskStore(database, name, actor.kind === "person" ? actor.name : "agent", clock),
      clock,
      new CountingIds(),
      coreSettings(),
      actor,
    );
  return {
    database,
    clock,
    projects,
    as,
    heldAsk: () =>
      storedMessage(new TaskStore(database, name, "agent", clock), "k-aaaaaa", "Ready?", {
        operation: "ask",
      }),
  };
}
async function snap(database: LodgeDatabase) {
  return {
    work: await database.db.selectFrom("work_threads").selectAll().orderBy("id").execute(),
    held: await database.db.selectFrom("held").selectAll().orderBy("seq").execute(),
    heads: await database.db.selectFrom("heads").selectAll().execute(),
  };
}
async function rev(database: LodgeDatabase) {
  return (await database.db.selectFrom("heads").select("rev").executeTakeFirst())?.rev;
}

test("held_approved_replied_closed_rebuilds_to_the_same_state", async () => {
  const { database, as, heldAsk } = await world();
  const bot = as(agent("coordinator")),
    ada = as(person("ada"));
  const h = await heldAsk();
  const ap = await ada.approve(h.held as number, {});
  if (ap.kind !== "message") throw new Error("not a message");
  const id = ap.written.ids[0] as string;
  await bot.reply(id, "coordinator", "Yes.");
  await ada.reply(id, "ada", "Good.", { where: "chat" });
  await bot.close(id, "coordinator", { text: "Done." });
  const before = await snap(database);
  await rebuild(database);
  expect(await snap(database)).toEqual(before);
  const t = (await bot.thread(id)).thread;
  expect(t.state).toBe(ThreadState.CLOSED);
  expect(t.messages.map((m) => m.by)).toEqual(["ada", "coordinator", "ada", "coordinator"]);
});

test("two_replies_racing_both_land_once", async () => {
  const { database, clock, as } = await world();
  const bot = as(agent("coordinator"));
  const id = (await bot.ask("k-aaaaaa", Raises.QUESTION, "coordinator", "Which?")).ids[0] as string;
  const store = new TaskStore(database, "storage", "agent", clock);
  const racer = as(agent("builder"));
  store.race = async () => {
    await racer.reply(id, "builder", "Second.");
  };
  const first = new Lodge(store, clock, new CountingIds(), coreSettings(), agent("coordinator"));
  await first.reply(id, "coordinator", "First.");
  const t = (await bot.thread(id)).thread;
  expect(t.messages.map((m) => m.text)).toEqual(["Which?", "Second.", "First."]);
  const [row] = await store.workThreads("k-aaaaaa");
  expect(row?.cursors).toHaveLength(3);
});

test("decline_leaves_no_trace_and_only_ada_approves", async () => {
  const { database, projects, as, heldAsk } = await world();
  const bot = as(agent("coordinator")),
    ada = as(person("ada"));
  const h = await heldAsk();
  await projects.addMember("storage", "bea", Role.OWNER, person("ada"));
  const bea = as(person("bea"));
  await expect(bea.approve(h.held as number, {})).rejects.toThrow(Forbidden);
  await ada.decline(h.held as number, "not mine", {});
  expect(await database.db.selectFrom("work_threads").selectAll().execute()).toEqual([]);
  expect((await bot.threads()).items).toEqual([]);
});

test("approval_of_a_work_message_leaves_heads_rev", async () => {
  const { database, as, heldAsk } = await world();
  const ada = as(person("ada"));
  const h = await heldAsk();
  const before = await rev(database);
  await ada.approve(h.held as number, {});
  expect(await rev(database)).toBe(before);
});

test("a_bad_work_thread_text_leaves_record_reads_working", async () => {
  const { database, clock, as } = await world();
  const raw = new TaskStore(database, "storage", "agent", clock);
  await raw.publishWorkThread(
    { id: "q-zzzzzz", about: "k-aaaaaa", base: null, text: "not a thread", messages: 1 },
    "x",
  );
  const bot = as(agent("coordinator"));
  const asked = await bot.ask("k-aaaaaa", Raises.DOUBT, "coordinator", "Why?");
  expect(asked.ids[0]).toMatch(/^q-/u);
  expect((await bot.threads()).read.unrecorded.map((p) => p.path)).toEqual([
    "work thread q-zzzzzz",
  ]);
});

test("other_project_work_threads_are_unreachable", async () => {
  const { database, clock, projects, as } = await world();
  const id = (
    await as(agent("coordinator")).ask("k-aaaaaa", Raises.QUESTION, "coordinator", "Which?")
  ).ids[0] as string;
  await projects.create("other", "ada");
  const other = new Lodge(
    new TaskStore(database, "other", "agent", clock),
    clock,
    new CountingIds(),
    coreSettings(),
    agent("coordinator"),
  );
  await expect(other.thread(id)).rejects.toThrow();
  expect((await other.threads()).items).toEqual([]);
});
