import { afterAll, expect, test } from "bun:test";
import { type Actor, agent, Lodge, type Placement, person, relaying } from "#app";
import { coreSettings, Raises } from "#core";
import { openDatabase, SqliteProjects, SqliteStore } from "#store";
import { CountingIds, FixedClock } from "./fakes.ts";
import { MemoryPlacements } from "./placement-fakes.ts";
import { FakeHub, machine } from "./relay-fakes.ts";
import { storedMessage } from "./stored-message.ts";

const TASK = "k-aaaaaa",
  OTHER_TASK = "k-bbbbbb",
  SESSION = "r-aaaaaa",
  LAPTOP = "m-laptop",
  DESK = "m-desk00",
  BEAS = "m-beas00",
  CLOUD = "session_01abc";
const database = await openDatabase(":memory:");
afterAll(() => database.close());
const clock = new FixedClock();
const projects = new SqliteProjects(database, clock);
let made = 0;
class TaskStore extends SqliteStore {
  override async workItem(id: string) {
    return id === TASK || id === OTHER_TASK
      ? { id, title: "A task", parent: null, creator: null, step: null }
      : null;
  }
}
const OWNERS: Readonly<Record<string, string>> = { [LAPTOP]: "ada", [DESK]: "ada", [BEAS]: "bea" };
// A project of ada's, a live session of hers on TASK placed on `on`, and its opened thread.
async function relayWorld(on = LAPTOP, kind: Placement["kind"] = "claude-code") {
  const project = `relay${++made}`;
  await projects.create(project, "ada");
  const hub = new FakeHub([machine(LAPTOP, "ada")]);
  const placements = new MemoryPlacements();
  const logs: string[] = [];
  const relay = relaying({
    hub,
    placements,
    store: (p) => new TaskStore(database, p, "lodge", clock),
    personOf: async (m) => (Object.hasOwn(OWNERS, m) ? (OWNERS[m] ?? null) : null),
    log: (line) => logs.push(line),
  });
  const ids = new CountingIds();
  const plain = (actor: Actor) =>
    new Lodge(new TaskStore(database, project, "x", clock), clock, ids, coreSettings(), actor);
  const as = (actor: Actor) => plain(actor).notifying((t) => relay.afterPublish(project, t));
  const own = as(agent(null, { id: SESSION, task: TASK }));
  const thread = (await own.ask(TASK, Raises.QUESTION, SESSION, "Session opened.")).ids[0] ?? "";
  await placements.place(project, {
    session: SESSION,
    task: TASK,
    machine: on,
    kind,
    mode: kind === "cloud" ? "" : "default",
    cloud: kind === "cloud" ? CLOUD : null,
    thread,
    relayed: 0,
    starter: "person",
    parent: null,
    root: TASK,
    depth: 0,
  });
  const ada = as(person("ada"));
  const store = new TaskStore(database, project, "x", clock);
  const cursors = async () =>
    (await store.workThreads()).find((row) => row.id === thread)?.cursors ?? [];
  const reply = (text: string) => ada.reply(thread, "ada", text, { where: "lodge page" });
  return {
    project,
    hub,
    placements,
    relay,
    as,
    plain,
    own,
    ada,
    thread,
    store,
    cursors,
    reply,
    logs,
  };
}

test("a_person_s_published_message_in_a_session_s_thread_is_sent_once_with_its_cursor", async () => {
  const w = await relayWorld();
  await w.reply("Use the second parser.");
  const cursor = (await w.cursors())[1];
  expect(w.hub.says).toEqual([
    {
      machine: LAPTOP,
      session: SESSION,
      upTo: cursor ?? -1,
      text: "Use the second parser.",
      cloud: null,
    },
  ]);
  await w.relay.afterPublish(w.project, w.thread);
  expect(w.hub.says).toHaveLength(1);
});
test("an_agent_s_message_as_the_person_and_the_session_s_own_reply_are_not_sent", async () => {
  const w = await relayWorld();
  await w.as(agent("coordinator")).reply(w.thread, "ada", "Written as ada.", { where: "chat" });
  await w.own.reply(w.thread, SESSION, "My own answer.");
  await w.as(agent("coordinator")).reply(w.thread, "coordinator", "A coordinator's note.");
  expect(w.hub.says).toEqual([]);
});
test("a_held_message_is_sent_once_approved_with_the_approval_s_cursor", async () => {
  const w = await relayWorld();
  const held = await storedMessage(w.store, w.thread, "Approve me.");
  expect(w.hub.says).toEqual([]);
  await w.ada.approve(held.held as number, {});
  const cursor = (await w.cursors())[1] ?? -1;
  expect(w.hub.says.map((s) => [s.upTo, s.text])).toEqual([[cursor, "Approve me."]]);
});
test("a_message_in_another_thread_is_not_sent", async () => {
  const w = await relayWorld();
  const other = (await w.ada.ask(OTHER_TASK, Raises.QUESTION, "ada", "Elsewhere?", { where: "x" }))
    .ids[0];
  await w.ada.reply(other ?? "", "ada", "Still elsewhere.", { where: "lodge page" });
  expect(w.hub.says).toEqual([]);
});
test("a_message_to_a_session_of_another_person_is_not_sent", async () => {
  const w = await relayWorld(BEAS);
  w.hub.machines.push(machine(BEAS, "bea"));
  await w.reply("For bea's session.");
  await w.as(agent("coordinator")).reply(w.thread, "bea", "Written as bea by a token.");
  await w.ada.reply(w.thread, "bea", "Written as bea by ada.");
  await w.relay.resend(BEAS);
  expect(w.hub.says).toEqual([]);
});
test("a_message_to_an_ended_session_is_not_sent", async () => {
  const w = await relayWorld();
  w.placements.ended.add(SESSION);
  await w.reply("Too late.");
  await w.relay.resend(LAPTOP);
  expect(w.hub.says).toEqual([]);
});
test("resend_sends_only_the_owner_s_messages_past_relayed", async () => {
  const w = await relayWorld();
  w.hub.accepts = false;
  await w.reply("First.");
  await w.placements.relayedUpTo(w.project, SESSION, (await w.cursors())[1] ?? 0);
  await w.own.reply(w.thread, SESSION, "My answer.");
  await w.as(agent("coordinator")).reply(w.thread, "coordinator", "A note.");
  await w.reply("Second.");
  w.hub.accepts = true;
  await w.relay.resend(LAPTOP);
  expect(w.hub.says.map((s) => s.text)).toEqual(["Second."]);
});
test("a_held_message_approved_while_the_runner_was_offline_is_resent_once", async () => {
  const w = await relayWorld();
  w.hub.machines = [];
  const held = await storedMessage(w.store, w.thread, "While away.");
  await w.ada.approve(held.held as number, {});
  expect(w.hub.says).toEqual([]);
  w.hub.machines = [machine(LAPTOP, "ada")];
  await w.relay.resend(LAPTOP);
  await w.own.reply(w.thread, SESSION, "Got it.");
  expect(w.hub.says.map((s) => s.text)).toEqual(["While away."]);
});
test("two_messages_whose_publishes_finish_out_of_order_are_both_sent_in_cursor_order", async () => {
  const w = await relayWorld();
  const quiet = w.plain(person("ada"));
  await quiet.reply(w.thread, "ada", "One.", { where: "lodge page" });
  await quiet.reply(w.thread, "ada", "Two.", { where: "lodge page" });
  const [, one = -1, two = -1] = await w.cursors();
  await Promise.all([
    w.relay.afterPublish(w.project, w.thread),
    w.relay.afterPublish(w.project, w.thread),
  ]);
  expect(w.hub.says.map((s) => [s.upTo, s.text])).toEqual([
    [one, "One."],
    [two, "Two."],
  ]);
});
test("a_say_the_hub_refuses_stops_the_chain_until_the_next_trigger", async () => {
  const w = await relayWorld();
  w.hub.accepts = false;
  await w.reply("One.");
  w.hub.accepts = true;
  await w.reply("Two.");
  expect(w.hub.says.map((s) => s.text)).toEqual(["One.", "Two."]);
});
test("a_declined_say_is_sent_again_from_relayed_at_the_next_trigger", async () => {
  const w = await relayWorld();
  await w.reply("One.");
  await w.relay.declined(LAPTOP, SESSION);
  expect(w.hub.says).toHaveLength(1);
  await w.own.reply(w.thread, SESSION, "Done with the brief.");
  expect(w.hub.says.map((s) => s.text)).toEqual(["One.", "One."]);
});
test("a_cloud_say_declined_by_the_runner_it_went_through_is_sent_again_at_the_next_trigger", async () => {
  const w = await relayWorld(LAPTOP, "cloud");
  w.hub.machines = [machine(DESK, "ada", true)];
  await w.reply("One.");
  await w.relay.declined(DESK, SESSION);
  await w.own.reply(w.thread, SESSION, "Busy.");
  expect(w.hub.says.map((s) => [s.machine, s.text])).toEqual([
    [DESK, "One."],
    [DESK, "One."],
  ]);
});
test("restart_sends_again_what_was_sent_before_the_runner_answered_the_start", async () => {
  const w = await relayWorld();
  await w.reply("Early.");
  await w.relay.restart(w.project, SESSION);
  expect(w.hub.says.map((s) => s.text)).toEqual(["Early.", "Early."]);
});
test("a_cloud_follow_up_with_the_starting_runner_offline_goes_through_another_with_cloud", async () => {
  const w = await relayWorld(LAPTOP, "cloud");
  w.hub.machines = [machine(DESK, "ada", false)];
  await w.reply("Without a cloud runner.");
  expect(w.hub.says).toEqual([]);
  w.hub.machines = [machine(DESK, "ada", true), machine(BEAS, "bea", true)];
  await w.relay.resend(BEAS);
  expect(w.hub.says).toEqual([]);
  await w.relay.resend(DESK);
  expect(w.hub.says).toMatchObject([
    { machine: DESK, session: SESSION, text: "Without a cloud runner.", cloud: CLOUD },
  ]);
});
test("a_cloud_follow_up_goes_through_the_starting_runner_when_it_is_online", async () => {
  const w = await relayWorld(LAPTOP, "cloud");
  w.hub.machines = [machine(DESK, "ada", true), machine(LAPTOP, "ada", true)];
  await w.reply("Follow up.");
  expect(w.hub.says).toMatchObject([{ machine: LAPTOP, cloud: CLOUD }]);
});
test("a_message_over_256_kib_is_sent_as_lodge_s_sentence_naming_its_size", async () => {
  const w = await relayWorld();
  await w.reply("x".repeat(300 * 1024));
  expect(w.hub.says.map((s) => s.text)).toEqual([
    "lodge left out a message of 307200 bytes, since a message sent to a session holds at most 256 KiB.",
  ]);
});
test("a_relayed_text_passes_the_one_cleaner", async () => {
  const w = await relayWorld();
  await w.reply("Line one​‮\nLine two");
  expect(w.hub.says.map((s) => s.text)).toEqual(["Line one\nLine two"]);
});
test("a_message_in_the_owner_s_name_whose_writer_is_a_session_is_not_sent", async () => {
  const w = await relayWorld();
  w.hub.accepts = false;
  await w.reply("Written by a session.");
  w.hub.accepts = true;
  class SessionWritten extends TaskStore {
    override async workThreads() {
      return (await super.workThreads()).map((row) => ({
        ...row,
        writers: row.writers.map(() => SESSION),
      }));
    }
  }
  const relay = relaying({
    hub: w.hub,
    placements: w.placements,
    store: (p) => new SessionWritten(database, p, "lodge", clock),
    personOf: async () => "ada",
    log: (line) => w.logs.push(line),
  });
  await relay.restart(w.project, SESSION);
  expect(w.hub.says).toEqual([]);
});
test("a_failed_pass_is_logged_by_session_without_the_text", async () => {
  const w = await relayWorld();
  const relay = relaying({
    hub: w.hub,
    placements: w.placements,
    store: () => {
      throw new Error("Secret message text");
    },
    personOf: async () => "ada",
    log: (line) => w.logs.push(line),
  });
  await relay.afterPublish(w.project, w.thread);
  expect(w.logs).toEqual([`relaying to ${SESSION} failed`]);
});
test("a_legacy_collision_message_with_for_is_never_sent_as_the_person", async () => {
  const w = await relayWorld();
  w.hub.accepts = false;
  await w.reply("Legacy agent words.");
  w.hub.accepts = true;
  class LegacyCollision extends TaskStore {
    override async workThreads() {
      return (await super.workThreads()).map((r) => ({
        ...r,
        text: r.text.replace("by: ada", 'by: ada\nfor: "ada"'),
      }));
    }
  }
  await relaying({
    hub: w.hub,
    placements: w.placements,
    store: (p) => new LegacyCollision(database, p, "lodge", clock),
    personOf: async () => "ada",
    log: (line) => w.logs.push(line),
  }).afterPublish(w.project, w.thread);
  expect(w.hub.says).toEqual([]);
});
