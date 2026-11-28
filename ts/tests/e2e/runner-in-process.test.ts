import { afterEach, expect, test } from "bun:test";
import { world } from "../api/world.ts";
import { agentWorld, alive } from "../runner/agent-world.ts";
import { cleanup } from "../runner/runner-io.ts";
import { result, servedRunner, until } from "./served-runner.ts";

afterEach(cleanup);
const agent = agentWorld();

// Only the real hub, socket handshake, and daemon together show a session going from launch to
// stop with the runner's own code on both sides of the link.
test("a_session_launched_on_the_page_runs_on_the_served_runner_replies_and_stops", async () => {
  const w = await world();
  const r = await servedRunner(w, agent, ["The parser is fixed"]);
  expect(r.urls).toEqual(["wss://lodge.test/api/v1/runner"]);

  const first = await r.launch("The parser is fixed");
  await result(w.asPerson("session-stop", { project: "work", session: first.session }));
  await until("stopped", async () => !alive(first.pid));
  await until("exited", async () => (await r.live(first.session)) === false);

  // The runner keeps a session for up to a second's drain of its replies after it exits.
  await until("ended on the runner", () => {
    r.h.timers.advance(100);
    return r.h.lines.some((l) => l.startsWith(`err: end ${first.session}`));
  });
  // SIGTERM with a session still running: serve itself ends its group.
  const second = await r.launch("The parser is fixed");
  process.emit("SIGTERM");
  expect(await r.serving).toBe(0);
  expect(alive(second.pid)).toBe(false);
  expect(r.h.lines.filter((l) => l.startsWith(`err: end ${second.session} `))).toHaveLength(1);

  expect(r.spawned()).toEqual(expect.arrayContaining([first.pid, second.pid]));
  expect(r.spawned().filter(alive)).toEqual([]);
  expect(r.logs()).not.toContain(r.token);
  expect(r.logs()).not.toContain("Fix the parser");
  await w.database.close();
});
