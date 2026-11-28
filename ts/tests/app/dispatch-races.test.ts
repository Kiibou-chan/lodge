import { expect, test } from "bun:test";
import { agent, type Placement } from "#app";
import {
  ADA,
  AS_SESSION,
  CHILD,
  type DispatchWorld,
  dispatchWorld,
  later,
  ROOT,
  request,
  SESSION,
} from "./dispatch-world.ts";

async function settled() {
  for (let n = 0; n < 100; n += 1) await Promise.resolve();
}
// Holds every placement until the answer is released.
function holdPlacing(w: DispatchWorld) {
  const gate = later<void>();
  const place = w.placements.place.bind(w.placements);
  w.placements.place = async (project: string, placed: Placement) => {
    await gate.promise;
    return place(project, placed);
  };
  return () => gate.settle();
}
const launchedRun = (w: DispatchWorld) => {
  const run = w.runs.changes.find((c) => c.change.change === "started" && c.change.id !== SESSION);
  if (run?.change.change !== "started") throw new Error("no run was started");
  return run.change;
};
test("a_stop_of_the_starter_during_a_launch_leaves_no_child_live_and_no_child_token_live", async () => {
  const w = await dispatchWorld();
  const release = holdPlacing(w);
  const launching = w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null));
  await settled();
  const stopping = w.dispatch.stop(ADA, "work", SESSION);
  await settled();
  release();
  await Promise.all([launching, stopping]);
  const child = launchedRun(w);
  expect((await w.placements.ofSession("work", child.id))?.live).toBe(false);
  expect(w.runs.revoked).toContain(child.token);
  expect(w.hub.stops.map(([, s]) => s)).toEqual([SESSION, child.id]);
});
test("a_launch_whose_starter_ended_outside_dispatch_before_its_start_is_refused_and_ended", async () => {
  const w = await dispatchWorld();
  const release = holdPlacing(w);
  const launching = w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null));
  await settled();
  await w.runs.change("work", AS_SESSION, { change: "ended", id: SESSION, claudeSession: null });
  release();
  expect(await launching).toEqual({
    kind: "refused",
    why: `session ${SESSION}, which asked for this start, has ended`,
  });
  expect(w.hub.starts).toHaveLength(0);
  expect(w.runs.revoked).toContain(launchedRun(w).token);
});
test("open_starts_asked_by_an_ended_session_of_a_chain_still_count_toward_its_ten", async () => {
  const w = await dispatchWorld();
  const asker = async (session: string) => {
    await w.placeLive({ session, parent: SESSION, starter: SESSION, depth: 1 });
    const as = agent(null, { id: session, task: ROOT });
    const kinds: string[] = [];
    for (let n = 0; n < 10; n += 1)
      kinds.push((await w.dispatch.launch(as, request(ROOT, "cloud", null))).kind);
    return kinds;
  };
  expect(await asker("r-a1ve01")).toEqual([...Array(8).fill("waiting"), "refused", "refused"]);
  await w.runs.change("work", ADA, { change: "ended", id: "r-a1ve01", claudeSession: null });
  expect(await asker("r-a1ve02")).toEqual(Array(10).fill("refused"));
  expect(w.items.items.filter((i) => !i.closed)).toHaveLength(8);
});
