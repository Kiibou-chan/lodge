import { expect, test } from "bun:test";
import { type Actor, AddOutcome, agent, Lodge, NotFound, person } from "#app";
import { coreSettings, parseThread, Raises, ThreadState } from "#core";
import { CountingIds, FixedClock, MemoryStore } from "./fakes.ts";
import { storedMessage } from "./stored-message.ts";
import { AREA, ENTRY, FIRST, raises, required } from "./support.ts";

const TASK = "k-aaaaaa",
  ARTEFACT = "a-bbbbbb";
function setup(
  items: [string, string][] = [
    [TASK, "Port the reader"],
    [ARTEFACT, "The reader's tests"],
  ],
) {
  const store = new MemoryStore([AREA, ENTRY, FIRST], { people: new Set(["ada"]) });
  store.workItems = new Map(items);
  const clock = new FixedClock(),
    ids = new CountingIds();
  const as = (actor: Actor) => new Lodge(store, clock, ids, coreSettings(), actor);
  return { store, lodge: as(agent("coordinator")), ada: as(person("ada")) };
}
const people = new Set(["ada"]);

test.each([[TASK], [ARTEFACT]])("ask_about_a_work_item_writes_a_work_thread %s", async (about) => {
  const { store, lodge } = setup();
  const before = new Map(store.files);
  const written = await lodge.ask(about.toUpperCase(), Raises.QUESTION, "coordinator", "Which?");
  expect(written.outcome).toBe(AddOutcome.PUBLISHED);
  expect(written.about).toBe(about);
  expect(store.publishes).toEqual([]);
  expect(store.files).toEqual(before);
  expect(store.workPublishes).toEqual([
    ["q-111111", about, "Thread q-111111: question asked by coordinator"],
  ]);
  const thread = parseThread(
    "",
    required(store.workThreadTexts.get("q-111111")),
    people,
    "work items",
  );
  expect(thread).toMatchObject({ about, raises: Raises.QUESTION, state: ThreadState.OPEN });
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
  expect(store.workPublishes.map(([, , message]) => message)).toEqual([
    `Thread ${id}: doubt raised by coordinator`,
    `Thread ${id}: ada reply`,
    `Thread ${id}: closed by coordinator`,
  ]);
  expect(store.publishes).toEqual([]);
  expect((await lodge.check(true))[0].ok).toBe(true);
  await raises(lodge.reply(id, "coordinator", "Again."), Error, `${id} is closed`);
});

test("an_unknown_work_item_is_refused_and_nothing_is_written", async () => {
  const { store, lodge } = setup([[TASK, "Port the reader"]]);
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
  await raises(
    lodge.ask("r-cccccc", Raises.DOUBT, "coordinator", "Why?"),
    NotFound,
    "no session named r-cccccc",
  );
  expect(store.askedFor).toEqual(["k-zzzzzz", ARTEFACT, "r-cccccc"]);
  expect(store.workPublishes).toEqual([]);
  expect(store.publishes).toEqual([]);
});

test("a_record_ask_never_asks_for_a_work_item", async () => {
  const { store, lodge } = setup();
  await lodge.ask("s-aaaaaa", Raises.DOUBT, "coordinator", "Why?");
  expect(store.askedFor).toEqual([]);
  expect(store.workPublishes).toEqual([]);
  expect(store.publishes).toHaveLength(1);
});

test("an_agent_writing_a_persons_words_on_a_work_thread_is_held", async () => {
  const { store, lodge, ada } = setup();
  const result = {
    outcome: AddOutcome.HELD,
    ...(await storedMessage(store, TASK, "Ready?", { operation: "ask" })),
  };
  expect(result.outcome).toBe(AddOutcome.HELD);
  expect(await lodge.held()).toMatchObject([{ kind: "message", operation: "ask", ref: TASK }]);
  expect(store.workPublishes).toEqual([]);
  const approved = await ada.approve(required(result.held), {});
  if (approved.kind !== "message") throw new Error("message expected");
  const id = required(approved.written.ids[0]);
  expect(store.workPublishes.map(([thread]) => thread)).toEqual([id]);
  expect(await lodge.held()).toEqual([]);
  expect((await lodge.thread(id)).thread.messages[0]).toMatchObject({ by: "ada", where: "chat" });
});

test("work_threads_wait_and_list_like_record_threads", async () => {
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
  expect(waiting.titles.get(TASK)).toBe("Port the reader");
  expect(waiting.titles.get(ARTEFACT)).toBe("The reader's tests");
  const listed = await lodge.threads();
  expect(listed.items.map((t) => t.id).sort()).toEqual([asked, told, record].sort());
});

test("record_and_work_threads_share_one_id_space", async () => {
  const { store } = setup();
  const ids: string[] = [];
  for (const about of [TASK, "s-aaaaaa", ARTEFACT]) {
    const lodge = new Lodge(store, new FixedClock(), new CountingIds(), coreSettings(), agent());
    ids.push(required((await lodge.ask(about, Raises.DOUBT, "coordinator", "Why?")).ids[0]));
  }
  expect(ids).toEqual(["q-111111", "q-222222", "q-333333"]);
});

test("a_work_thread_text_that_does_not_parse_is_a_listed_problem_not_a_failure", async () => {
  const { store, lodge } = setup();
  const good = required((await lodge.ask(TASK, Raises.QUESTION, "coordinator", "Which?")).ids[0]);
  store.workThreadTexts.set("q-zzzzzz", "not a thread");
  store.workAbout.set("q-zzzzzz", TASK);
  const record = await lodge.ask("s-aaaaaa", Raises.DOUBT, "coordinator", "Why?");
  expect(record.outcome).toBe(AddOutcome.PUBLISHED);
  const listed = await lodge.threads();
  expect(listed.items.map((t) => t.id)).toContain(good);
  expect(listed.read.unrecorded.map((p) => p.path)).toEqual(["work thread q-zzzzzz"]);
  expect((await lodge.reply(good, "coordinator", "Still?")).outcome).toBe(AddOutcome.PUBLISHED);
});

test("show_of_a_work_thread_gives_its_subjects_title_open_or_closed", async () => {
  const { lodge } = setup();
  const id = required((await lodge.ask(TASK, Raises.QUESTION, "coordinator", "Which?")).ids[0]);
  expect((await lodge.thread(id)).subject).toBe("Port the reader");
  await lodge.close(id, "coordinator", { text: "Done." });
  expect((await lodge.thread(id)).subject).toBe("Port the reader");
});
