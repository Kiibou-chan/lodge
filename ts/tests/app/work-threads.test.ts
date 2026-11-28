import { expect, test } from "bun:test";
import { type Actor, AddOutcome, agent, Lodge, NotFound, person, type WorkItems } from "#app";
import { coreSettings, load, Raises, ThreadState, tree } from "#core";
import { CountingIds, FixedClock, MemoryStore } from "./fakes.ts";
import { AREA, ENTRY, FIRST, raises, required } from "./support.ts";

const TASK = "k-aaaaaa",
  ARTEFACT = "a-bbbbbb";
function items(...ids: string[]): WorkItems & { readonly asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    async exists(id) {
      asked.push(id);
      return ids.includes(id);
    },
  };
}
function setup(work: WorkItems = items(TASK, ARTEFACT)) {
  const store = new MemoryStore([AREA, ENTRY, FIRST], { people: new Set(["ada"]) });
  const clock = new FixedClock(),
    ids = new CountingIds();
  const as = (actor: Actor) => new Lodge(store, clock, ids, coreSettings(), actor, work);
  return { store, lodge: as(agent("coordinator")), ada: as(person("ada")) };
}

test.each([
  [TASK, "work/threads/q-111111.md"],
  [ARTEFACT, "work/threads/q-111111.md"],
])("ask_about_a_work_item_writes_a_work_thread %s", async (about, path) => {
  const { store, lodge } = setup();
  const written = await lodge.ask(about.toUpperCase(), Raises.QUESTION, "coordinator", "Which?");
  expect(written.outcome).toBe(AddOutcome.PUBLISHED);
  expect(written.about).toBe(about);
  expect([...required(store.publishes[0])[0].keys()]).toEqual([path]);
  const thread = required(load(tree({ rev: null, files: store.files })).threads.get("q-111111"));
  expect(thread.about).toBe(about);
  expect(thread.raises).toBe(Raises.QUESTION);
});

test("reply_and_close_work_on_a_work_thread", async () => {
  const { store, lodge, ada } = setup();
  const id = required((await lodge.ask(TASK, Raises.DOUBT, "coordinator", "Why?")).ids[0]);
  await ada.reply(id, "ada", "Because.", { where: "chat" });
  await lodge.close(id, "coordinator", { text: "Done." });
  const shown = await lodge.thread(id);
  expect(shown.about).toBeNull();
  expect(shown.thread.state).toBe(ThreadState.CLOSED);
  expect(shown.thread.messages.map((m) => m.by)).toEqual(["coordinator", "ada", "coordinator"]);
  expect([...store.files.keys()].filter((p) => p.startsWith("work/"))).toEqual([
    `work/threads/${id}.md`,
  ]);
  expect((await lodge.check(true))[0].ok).toBe(true);
});

test("an_unknown_work_item_is_refused_and_nothing_is_written", async () => {
  const work = items(TASK);
  const { store, lodge } = setup(work);
  await raises(
    lodge.ask("k-zzzzzz", Raises.DOUBT, "coordinator", "Why?"),
    NotFound,
    "no task named k-zzzzzz",
  );
  await raises(
    lodge.ask(ARTEFACT, Raises.DOUBT, "coordinator", "Why?"),
    NotFound,
    `no artefact named ${ARTEFACT}`,
  );
  expect(work.asked).toEqual(["k-zzzzzz", ARTEFACT]);
  expect(store.publishes).toEqual([]);
});

test("without_a_work_item_check_every_work_item_is_unknown", async () => {
  const store = new MemoryStore([AREA, ENTRY, FIRST]);
  const lodge = new Lodge(store, new FixedClock(), new CountingIds(), coreSettings(), agent());
  await raises(
    lodge.ask(TASK, Raises.DOUBT, "coordinator", "Why?"),
    NotFound,
    `no task named ${TASK}`,
  );
});

test("an_agent_writing_a_persons_words_on_a_work_thread_is_held", async () => {
  const { store, lodge, ada } = setup();
  const result = await lodge.ask(TASK, Raises.QUESTION, "ada", "Ready?", { where: "chat" });
  expect(result.outcome).toBe(AddOutcome.HELD);
  expect(await lodge.held()).toMatchObject([{ kind: "message", operation: "ask", ref: TASK }]);
  expect(store.publishes).toEqual([]);
  const approved = await ada.approve(required(result.held));
  if (approved.kind !== "message") throw new Error("message expected");
  const id = required(approved.written.ids[0]);
  expect([...required(store.publishes[0])[0].keys()]).toEqual([`work/threads/${id}.md`]);
  expect((await lodge.thread(id)).thread.messages[0]).toMatchObject({ by: "ada", where: "chat" });
});

test("work_threads_wait_like_record_threads", async () => {
  const { lodge, ada } = setup();
  const asked = required((await lodge.ask(TASK, Raises.QUESTION, "coordinator", "Which?")).ids[0]);
  const told = required(
    (await ada.ask(ARTEFACT, Raises.DOUBT, "ada", "Too wide.", { where: "chat" })).ids[0],
  );
  const record = required(
    (await lodge.ask("s-aaaaaa", Raises.DOUBT, "coordinator", "Why?")).ids[0],
  );
  const waiting = await lodge.threadsWaiting();
  expect(waiting.forAgent.map((t) => t.id)).toEqual([told]);
  expect(waiting.forAuthor.map((t) => t.id).sort()).toEqual([asked, record].sort());
  expect(waiting.titles.has(TASK)).toBe(false);
  expect((await lodge.threads()).items.map((t) => t.id).sort()).toEqual(
    [asked, told, record].sort(),
  );
});
