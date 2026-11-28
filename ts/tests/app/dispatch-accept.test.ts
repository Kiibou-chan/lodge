import { expect, test } from "bun:test";
import { Conflict, Forbidden, NotFound, person } from "#app";
import {
  ADA,
  AS_SESSION,
  CHILD,
  type DispatchWorld,
  dispatchWorld,
  ROOT,
  request,
  SESSION,
} from "./dispatch-world.ts";
import { LAPTOP, task } from "./start-world.ts";

async function heldCloud(w: DispatchWorld): Promise<string> {
  const held = await w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null));
  if (held.kind !== "waiting") throw new Error("the cloud start was not held");
  return held.item;
}
test("an_accepted_start_keeps_the_asking_sessions_chain_and_asks_the_rules_as_that_session", async () => {
  const w = await dispatchWorld();
  const item = await heldCloud(w);
  w.asked.length = 0;
  expect(await w.dispatch.acceptStart(ADA, "work", item, 0)).toMatchObject({
    kind: "started",
    cloud: "session_abc",
  });
  expect(w.asked).toEqual([{ actor: AS_SESSION, task: CHILD, agent: "cloud" }]);
  expect(w.hub.starts[0]?.start).toMatchObject({ starter: SESSION, root: ROOT, depth: 1 });
  expect(w.items.items.map((i) => [i.kind, i.closed])).toEqual([["start", "launched"]]);
});
test("an_accept_with_a_stale_seen_is_refused_and_the_item_stays_open", async () => {
  const w = await dispatchWorld();
  const item = await heldCloud(w);
  w.seen.set(CHILD, 7);
  expect(await w.dispatch.acceptStart(ADA, "work", item, 6)).toEqual({
    kind: "refused",
    why: `${CHILD} changed after you read it; read it again`,
  });
  expect(w.hub.starts).toEqual([]);
  expect(await w.items.open("work")).toHaveLength(1);
});
test("only_the_person_the_item_is_for_accepts_it", async () => {
  const w = await dispatchWorld();
  const item = await heldCloud(w);
  await expect(w.dispatch.acceptStart(person("bo"), "work", item, 0)).rejects.toThrow(Forbidden);
  await expect(w.dispatch.acceptStart(AS_SESSION, "work", item, 0)).rejects.toThrow(Forbidden);
  await expect(w.dispatch.acceptStart(ADA, "work", "99", 0)).rejects.toThrow(NotFound);
  expect(w.hub.starts).toEqual([]);
});
test("a_started_item_is_not_accepted", async () => {
  const w = await dispatchWorld();
  await w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null));
  const [started] = await w.items.open("work");
  await expect(w.dispatch.acceptStart(ADA, "work", started?.id ?? "", 0)).rejects.toThrow(Conflict);
});
test("an_accept_on_a_task_assigned_to_someone_else_since_is_refused", async () => {
  const w = await dispatchWorld();
  const item = await heldCloud(w);
  w.tasks[1] = task(CHILD, ROOT, "bo");
  expect(await w.dispatch.acceptStart(ADA, "work", item, 0)).toEqual({
    kind: "refused",
    why: `${CHILD} is now assigned to bo; dismiss this start`,
  });
  expect(w.hub.starts).toEqual([]);
});
test("an_accept_with_no_runner_online_is_refused_and_the_item_stays_open", async () => {
  const w = await dispatchWorld();
  const item = await heldCloud(w);
  w.hub.machines = [];
  expect(await w.dispatch.acceptStart(ADA, "work", item, 0)).toEqual({
    kind: "refused",
    why: "no runner of ada's with cloud is online; start one, then launch again",
  });
  expect(await w.items.open("work")).toHaveLength(1);
  expect(w.runs.tokens).toHaveLength(1);
});
test("an_accept_whose_asking_session_has_ended_is_refused_and_the_item_closed", async () => {
  const w = await dispatchWorld();
  const item = await heldCloud(w);
  await w.runs.change("work", ADA, { change: "ended", id: SESSION });
  w.placements.ended.add(SESSION);
  expect(await w.dispatch.acceptStart(ADA, "work", item, 0)).toEqual({
    kind: "refused",
    why: `session ${SESSION}, which asked for this start, has ended`,
  });
  expect(w.items.items.map((i) => i.closed)).toEqual(["ended"]);
});
test("the_persons_own_waiting_start_is_launched_as_hers", async () => {
  const w = await dispatchWorld();
  w.hub.machines = [];
  const waiting = await w.dispatch.launch(ADA, request(ROOT, "codex"));
  if (waiting.kind !== "waiting") throw new Error("the start did not wait");
  w.hub.machines = [LAPTOP];
  expect(await w.dispatch.acceptStart(ADA, "work", waiting.item, 0)).toMatchObject({
    kind: "started",
  });
  expect(w.asked.at(-1)).toEqual({ actor: ADA, task: ROOT, agent: "codex" });
  expect(w.hub.starts[0]?.start).toMatchObject({ starter: "person", depth: 0, mode: "read-only" });
  expect(w.items.items.map((i) => i.closed)).toEqual(["launched"]);
});
