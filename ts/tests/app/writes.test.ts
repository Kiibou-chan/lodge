import { expect, test } from "bun:test";
import { AddOutcome, agent, messageHandler, person } from "#app";
import { load, Raises, threadPath } from "#core";
import { CountingIds } from "./fakes.ts";
import { draft, setup } from "./held-support.ts";
import { wired } from "./support.ts";

test("an_agent_decision_with_her_quote_passes_the_checks", async () => {
  const { lodge } = setup(agent("coordinator"));
  const result = await lodge.add([["d.md", draft("coordinator")]]);
  expect(result.outcome).toBe(AddOutcome.PUBLISHED);
  expect(result.check.ok).toBe(true);
  expect((await lodge.check(false))[0].ok).toBe(true);
});

test("an_agents_add_decided_by_a_person_is_refused_naming_confirm", async () => {
  const { store, lodge } = setup(agent());
  await expect(lodge.add([["d.md", draft()]])).rejects.toThrow(
    "record it under your own role with her quote; she confirms it with lodge confirm",
  );
  expect(store.files.size).toBe(0);
  expect(await store.held()).toEqual([]);
});

test("an_agents_message_in_her_name_is_the_agents_until_confirmed", async () => {
  const { store, lodge } = setup(agent("coordinator"));
  const d = await wired(store, undefined, undefined, person("ada")).add([["d.md", draft()]]);
  const result = await lodge.ask(d.ids[0] as string, Raises.QUESTION, "ada", "Keep it?", {
    where: "chat",
  });
  const h = (await store.held())[0];
  if (!h) throw new Error("the message must have a flagged act");
  expect(h).toMatchObject({ kind: "act", act: "message", state: "flagged", person: "ada" });
  expect((await lodge.thread(result.ids[0] as string)).thread.messages[0]).toMatchObject({
    by: "coordinator",
    for: "ada",
    text: "Keep it?",
  });
  const her = wired(store, undefined, undefined, person("ada"));
  await her.approve(h.seq, {
    message: messageHandler((_project, actor) => wired(store, undefined, undefined, actor)),
  });
  const thread = (await her.thread(result.ids[0] as string)).thread;
  expect(thread.messages[1]).toMatchObject({
    by: "ada",
    where: "held list",
    text: "I confirm message 1, written for me by coordinator.",
  });
  expect(store.files.get(threadPath(thread.id))).toContain(
    "I confirm message 1, written for me by coordinator.",
  );
  expect(await store.held()).toEqual([]);
});

test("a_reversed_message_is_withdrawn_by_her", async () => {
  const { store, lodge } = setup(agent("coordinator"));
  store.workItems.set("k-aaaaaa", "A task");
  const result = await lodge.ask("k-aaaaaa", Raises.QUESTION, "ada", "Keep it?", { where: "chat" });
  const h = (await store.held())[0];
  if (!h) throw new Error("the message must have a flagged act");
  await wired(store, undefined, undefined, person("ada")).decline(h.seq, "I changed my mind.", {
    message: messageHandler((_project, actor) => wired(store, undefined, undefined, actor)),
  });
  const thread = (await lodge.thread(result.ids[0] as string)).thread;
  expect(thread.messages[1]).toMatchObject({ by: "ada", where: "held list" });
  expect(thread.messages[1]?.text).toContain("Message 1");
  expect(thread.messages[1]?.text).toContain("withdrawn");
  expect(thread.messages[1]?.text).toContain("I changed my mind.");
  expect((await store.actHistory())[0]?.state).toBe("reversed");
});

test("a_held_draft_stored_before_q1_still_waits", async () => {
  const { store } = setup();
  const seq = await store.hold({
    kind: "add",
    person: "ada",
    by: "coordinator",
    drafts: [["d.md", draft()]],
    attachments: [],
    importing: false,
    message: "Old draft",
  });
  const her = wired(store, undefined, undefined, person("ada"));
  expect(await her.held()).toMatchObject([{ seq, state: "open" }]);
  expect((await her.approve(seq, {})).kind).toBe("add");
  expect(await store.held()).toEqual([]);
  expect(store.files.size).toBe(1);
});

test("her_existing_confirmation_path_confirms_a_quoted_change_to_her_decision", async () => {
  const { store, clock, lodge } = setup(agent("coordinator"));
  const her = wired(store, clock, new CountingIds(), person("ada"));
  const earlier = await her.add([["d.md", draft()]]);
  clock.start = { ...clock.start, epochMs: clock.start.epochMs + 1000 };
  const added = await lodge.add([
    [
      "d.md",
      draft("coordinator").replace(
        "scope: process",
        `scope: process\nnarrows: [${earlier.ids[0]}]`,
      ),
    ],
  ]);
  expect(added.outcome).toBe(AddOutcome.PUBLISHED);
  expect(
    (await her.waitingFor("work", "ada")).find((i) => i.kind === "decision to confirm"),
  ).toMatchObject({ decision: added.ids[0] });
  clock.start = { ...clock.start, epochMs: clock.start.epochMs + 1000 };
  const confirmed = await her.confirm(added.ids, "Confirmed.");
  expect(confirmed.outcome).toBe(AddOutcome.PUBLISHED);
  expect(load((await store.trees())[0]).decisions.get(confirmed.ids[0] as string)).toMatchObject({
    decidedBy: "ada",
    confirms: added.ids,
  });
  expect(
    (await her.waitingFor("work", "ada")).filter((i) => i.kind === "decision to confirm"),
  ).toEqual([]);
});

test("a_flagged_work_message_notifies_the_notifying_lodge_once", async () => {
  const { store, lodge } = setup(agent("coordinator"));
  store.workItems.set("k-aaaaaa", "A task");
  const notified: string[] = [];
  const result = await lodge
    .notifying(async (id) => {
      notified.push(id);
    })
    .ask("k-aaaaaa", Raises.QUESTION, "ada", "Keep it?", { where: "chat" });
  expect(notified).toEqual([...result.ids]);
});
