import { expect, test } from "bun:test";
import {
  ADA,
  AS_SESSION,
  CHILD,
  type DispatchWorld,
  dispatchWorld,
  GRANDCHILD,
  request,
  SESSION,
} from "./dispatch-world.ts";

const KID = "r-k1d001",
  GRAND = "r-grand1";
async function withKid(w: DispatchWorld) {
  await w.placeLive({ session: KID, task: CHILD, parent: SESSION, starter: SESSION, depth: 1 });
  const held = await w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null));
  if (held.kind !== "waiting") throw new Error("the cloud start was not held");
}
const endedByHook = (w: DispatchWorld, session: string) =>
  w.runs.change("work", AS_SESSION, { change: "ended", id: session, claudeSession: null });
const closed = (w: DispatchWorld) => w.items.items.map((i) => [i.kind, i.closed]);

test("a_session_whose_run_its_hook_ended_ends_its_tree_on_its_exit", async () => {
  const w = await dispatchWorld();
  await withKid(w);
  await endedByHook(w, SESSION);
  await w.dispatch.exited("m-laptop", SESSION, 0, null);
  expect(w.hub.stops).toEqual([["m-laptop", KID]]);
  expect(w.runs.hasEnded(KID)).toBe(true);
  expect(closed(w)).toEqual([["start", "ended"]]);
});
test("a_session_end_ends_the_tree_before_the_exit_and_the_exit_then_ends_nothing_more", async () => {
  const w = await dispatchWorld();
  await withKid(w);
  await endedByHook(w, SESSION);
  await w.dispatch.sessionEnded("work", SESSION);
  const stops: [string, string][] = [
    ["m-laptop", SESSION],
    ["m-laptop", KID],
  ];
  expect(w.hub.stops).toEqual(stops);
  expect(closed(w)).toEqual([["start", "ended"]]);
  await w.dispatch.exited("m-laptop", SESSION, 0, null);
  await w.dispatch.sessionEnded("work", SESSION);
  expect(w.hub.stops).toEqual(stops);
  expect(w.runs.changes.filter((c) => c.change.change === "ended")).toHaveLength(2);
});
test("a_reply_after_the_run_ended_and_before_the_exit_is_written_and_one_after_it_is_dropped", async () => {
  const w = await dispatchWorld();
  await endedByHook(w, SESSION);
  await w.dispatch.sessionEnded("work", SESSION);
  await w.dispatch.reply("m-laptop", SESSION, "the last answer");
  await w.dispatch.exited("m-laptop", SESSION, 0, null);
  await w.dispatch.reply("m-laptop", SESSION, "too late");
  expect(w.messages.map((m) => [m.ref, m.text])).toEqual([["q-r00t00", "the last answer"]]);
});
test("a_reply_or_exit_from_another_machine_is_dropped", async () => {
  const w = await dispatchWorld();
  await withKid(w);
  await w.dispatch.reply("m-bo0000", SESSION, "not from its runner");
  await w.dispatch.exited("m-bo0000", SESSION, 0, null);
  expect(w.messages).toHaveLength(0);
  expect(w.hub.stops).toEqual([]);
  expect(w.runs.hasEnded(SESSION)).toBe(false);
});
test("a_stop_carries_on_past_a_member_whose_run_ended_while_the_tree_was_read", async () => {
  const w = await dispatchWorld();
  await w.placeLive({ session: KID, task: CHILD, parent: SESSION, starter: SESSION, depth: 1 });
  await w.placeLive({ session: GRAND, task: GRANDCHILD, parent: KID, starter: KID, depth: 2 });
  const below = w.placements.below.bind(w.placements);
  w.placements.below = async (project, session) => {
    const found = await below(project, session);
    await endedByHook(w, KID);
    return found;
  };
  expect(await w.dispatch.stop(ADA, "work", SESSION)).toEqual([SESSION, KID, GRAND]);
  expect(w.hub.stops.map(([, s]) => s)).toEqual([SESSION, KID, GRAND]);
  expect(w.runs.hasEnded(GRAND)).toBe(true);
});
test("welcome_keeps_no_session_its_parents_tree_end_ended", async () => {
  const w = await dispatchWorld();
  await w.placeLive({ session: KID, task: CHILD, parent: SESSION, starter: SESSION, depth: 1 });
  expect(await w.dispatch.welcome("m-laptop", [KID])).toEqual([]);
  expect(w.runs.hasEnded(KID)).toBe(true);
});
test("an_exit_with_the_agents_reason_ends_the_run_with_it_cleaned_and_marked_as_the_agents", async () => {
  const w = await dispatchWorld();
  await w.dispatch.exited("m-laptop", SESSION, 1, {
    by: "agent",
    text: "the agent's\nwords\u200b",
  });
  const end = w.runs.changes.find((c) => c.change.change === "ended");
  expect(end?.change).toEqual({
    change: "ended",
    id: SESSION,
    claudeSession: null,
    reason: { by: "agent", text: "the agent's words" },
    step: null,
    entry: null,
  });
  const run = (await w.runs.runs("work")).find((r) => r.id === SESSION);
  expect(run?.endReason).toEqual({ by: "agent", text: "the agent's words" });
});
test("a_blank_reason_ends_the_run_with_none", async () => {
  const w = await dispatchWorld();
  await w.dispatch.exited("m-laptop", SESSION, 0, { by: "agent", text: " \n " });
  const run = (await w.runs.runs("work")).find((r) => r.id === SESSION);
  expect(run?.endReason).toBeNull();
});
test("an_exit_with_the_runners_code_ends_the_run_with_that_code", async () => {
  const w = await dispatchWorld();
  await w.dispatch.exited("m-laptop", SESSION, 0, { by: "runner", code: "no-thread" });
  const run = (await w.runs.runs("work")).find((r) => r.id === SESSION);
  expect(run?.endReason).toEqual({ by: "runner", code: "no-thread" });
});
test("the_reason_goes_on_the_named_sessions_run_only_and_not_on_the_tree_below_it", async () => {
  const w = await dispatchWorld();
  await withKid(w);
  await w.dispatch.exited("m-laptop", SESSION, 1, { by: "agent", text: "the parent's words" });
  const runs = await w.runs.runs("work");
  expect(runs.find((r) => r.id === KID)?.ended).not.toBeNull();
  expect(runs.find((r) => r.id === KID)?.endReason).toBeNull();
  expect(runs.find((r) => r.id === SESSION)?.endReason).toEqual({
    by: "agent",
    text: "the parent's words",
  });
});
