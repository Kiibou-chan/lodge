import { expect, test } from "bun:test";
import { agent, Conflict, Forbidden, type LaunchAnswer, NotFound } from "#app";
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
  GRAND = "r-grand1",
  CLOUD = "r-c10d01";
async function tree(w: DispatchWorld) {
  await w.placeLive({ session: KID, task: CHILD, parent: SESSION, starter: SESSION, depth: 1 });
  await w.placeLive({ session: CLOUD, kind: "cloud", mode: "", parent: SESSION, depth: 1 });
  await w.placeLive({ session: GRAND, task: GRANDCHILD, parent: KID, starter: KID, depth: 2 });
}
const endedBy = (w: DispatchWorld) =>
  w.runs.changes.flatMap((c) =>
    c.change.change === "ended" ? [[c.change.id, c.actor] as const] : [],
  );
test("stopping_a_session_stops_its_children_and_grandchildren_named_one_first", async () => {
  const w = await dispatchWorld();
  await tree(w);
  expect(await w.dispatch.stop(ADA, "work", SESSION)).toEqual([SESSION, KID, CLOUD, GRAND]);
  expect(w.hub.stops).toEqual([
    ["m-laptop", SESSION],
    ["m-laptop", KID],
    ["m-laptop", GRAND],
  ]);
  expect(endedBy(w)).toEqual([
    [SESSION, "ada"],
    [KID, "ada"],
    [CLOUD, "ada"],
    [GRAND, "ada"],
  ]);
  expect(await w.placements.liveOn("m-laptop")).toEqual([]);
});
test("a_session_stops_only_the_sessions_below_it", async () => {
  const w = await dispatchWorld();
  await tree(w);
  const kid = agent(null, { id: KID, task: CHILD });
  await expect(w.dispatch.stop(kid, "work", SESSION)).rejects.toThrow(Forbidden);
  await expect(w.dispatch.stop(kid, "work", CLOUD)).rejects.toThrow(Forbidden);
  await expect(w.dispatch.stop(agent(null, null), "work", GRAND)).rejects.toThrow(Forbidden);
  expect(await w.dispatch.stop(AS_SESSION, "work", KID)).toEqual([KID, GRAND]);
  expect(w.hub.stops).toEqual([
    ["m-laptop", KID],
    ["m-laptop", GRAND],
  ]);
});
test("stopping_an_ended_or_unknown_session_is_refused", async () => {
  const w = await dispatchWorld();
  await tree(w);
  await w.dispatch.stop(ADA, "work", KID);
  await expect(w.dispatch.stop(ADA, "work", KID)).rejects.toThrow(Conflict);
  await expect(w.dispatch.stop(ADA, "work", "r-n0ne00")).rejects.toThrow(NotFound);
  expect(w.hub.stops).toHaveLength(2);
});
test("a_stopped_session_closes_the_starts_it_asked_for_and_its_own_started_item", async () => {
  const w = await dispatchWorld();
  const started = (await w.dispatch.launch(
    AS_SESSION,
    request(CHILD, "claude-code", null),
  )) as Extract<LaunchAnswer, { kind: "started" }>;
  await w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null));
  expect(await w.dispatch.stop(ADA, "work", SESSION)).toEqual([SESSION, started.session]);
  expect(w.items.items.map((i) => [i.kind, i.closed])).toEqual([
    ["started", "stopped"],
    ["start", "ended"],
  ]);
});
