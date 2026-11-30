import { expect, test } from "bun:test";
import { type Actor, agent, Lodge, person } from "#app";
import { coreSettings, Raises } from "#core";
import { CountingIds, FixedClock, MemoryStore } from "./fakes.ts";
import { storedMessage } from "./stored-message.ts";
import { AREA, ENTRY, FIRST, required } from "./support.ts";

const TASK = "k-aaaaaa";
function setup() {
  const store = new MemoryStore([AREA, ENTRY, FIRST], { people: new Set(["ada"]) });
  store.workItems = new Map([[TASK, "Port the reader"]]);
  const published: string[] = [];
  const clock = new FixedClock(),
    ids = new CountingIds();
  const as = (actor: Actor) =>
    new Lodge(store, clock, ids, coreSettings(), actor).notifying(async (thread) => {
      published.push(thread);
    });
  return { store, published, coordinator: as(agent("coordinator")), ada: as(person("ada")) };
}

test("a_work_thread_publish_reports_its_thread_once_per_write", async () => {
  const { published, coordinator, ada } = setup();
  const id = required(
    (await coordinator.ask(TASK, Raises.QUESTION, "coordinator", "Which?")).ids[0],
  );
  await ada.reply(id, "ada", "This one.", { where: "lodge page" });
  await coordinator.close(id, "coordinator", { text: "Done." });
  expect(published).toEqual([id, id, id]);
});
test("a_held_message_reports_nothing_until_its_approval_publishes_it", async () => {
  const { store, published, coordinator, ada } = setup();
  const id = required(
    (await coordinator.ask(TASK, Raises.QUESTION, "coordinator", "Which?")).ids[0],
  );
  published.length = 0;
  await storedMessage(store, id, "Written as ada by an agent.");
  expect(published).toEqual([]);
  const seq = required((await store.held())[0]).seq;
  await ada.approve(seq, {});
  expect(published).toEqual([id]);
});
test("a_record_thread_and_a_failed_write_report_nothing", async () => {
  const { published, coordinator } = setup();
  await coordinator.ask("s-aaaaaa", Raises.DOUBT, "coordinator", "Why?");
  await expect(coordinator.reply("q-999999", "coordinator", "No such thread.")).rejects.toThrow();
  expect(published).toEqual([]);
});
test("a_lodge_without_a_listener_writes_as_before", async () => {
  const store = new MemoryStore([AREA, ENTRY, FIRST], { people: new Set(["ada"]) });
  store.workItems = new Map([[TASK, "Port the reader"]]);
  const lodge = new Lodge(store, new FixedClock(), new CountingIds(), coreSettings(), agent());
  const written = await lodge.ask(TASK, Raises.QUESTION, "coordinator", "Which?");
  expect(written.ids).toHaveLength(1);
});
