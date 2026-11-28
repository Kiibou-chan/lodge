import { expect, test } from "bun:test";
import { CLOSE, type Start } from "#core";
import { failure, flush, LAPTOP, result, runnerWorld } from "./runner-world.ts";

type World = Awaited<ReturnType<typeof runnerWorld>>;
type Started = { kind: "started"; session: string; machine: string; cloud: string | null };

// The laptop registered to ada and connected, and one session of hers launched on it.
async function placed(agent = "claude-code") {
  const w = await runnerWorld();
  await w.register(LAPTOP, "ada");
  await w.connect();
  const { session } = await result<Started>(w.launch(agent));
  const start = w.received.find((m): m is Start => m.type === "start" && m.session === session);
  if (!start) throw new Error("no start was sent");
  return { w, session, token: start.token };
}
const show = (w: World, session: string, token: string) =>
  w.fetch(w.request("session-show", { project: "work", session }, token));

test("revoking_a_machine_ends_its_sessions_refuses_their_tokens_and_closes_its_link", async () => {
  const { w, session, token } = await placed();
  if (token === null) throw new Error("no session token");
  expect((await show(w, session, token)).status).toBe(200);
  const asked = await result<{ kind: string; item: string }>(
    w.fetch(
      w.request("session-launch", { project: "work", task: w.task, agent: "claude-code" }, token),
    ),
  );
  w.answerWith(() => null);
  const held = await result<{ kind: string }>(
    w.fetch(w.request("session-launch", { project: "work", task: w.task, agent: "cloud" }, token)),
  );
  expect(held).toMatchObject({ kind: "waiting", reason: "held" });
  expect(asked).toMatchObject({ kind: "started" });
  expect((await w.call("machine-revoke", { machine: LAPTOP })).status).toBe(200);
  expect(await failure(show(w, session, token))).toMatchObject({ status: 401 });
  expect((await w.runners.placements.ofSession("work", session))?.live).toBe(false);
  expect(await w.runners.placements.liveOn(LAPTOP)).toEqual([]);
  expect(await w.options.startItems.open("work")).toEqual([]);
  expect(w.closed()?.code).toBe(CLOSE.unknown);
  expect(w.runners.hub.online("ada")).toEqual([]);
  await w.database.close();
});
test("revoking_a_machine_answers_its_pending_start_as_lost", async () => {
  const { w } = await placed();
  w.answerWith(() => null);
  const launching = w.launch();
  for (let i = 0; i < 20 && w.received.filter((m) => m.type === "start").length < 2; i++)
    await flush();
  expect((await w.call("machine-revoke", { machine: LAPTOP })).status).toBe(200);
  expect(await result(launching)).toMatchObject({
    kind: "refused",
    why: expect.stringContaining("did not answer"),
  });
  expect(await w.runners.placements.liveOn(LAPTOP)).toEqual([]);
  await w.database.close();
});
// A cloud session runs off the machine and holds no session token, and its follow-ups go through
// any runner of hers, so a revoke leaves it live, as a closed link does.
test("revoking_a_machine_leaves_a_cloud_session_it_started_live", async () => {
  const { w, session, token } = await placed("cloud");
  expect(token).toBeNull();
  expect((await w.call("machine-revoke", { machine: LAPTOP })).status).toBe(200);
  expect((await w.runners.placements.ofSession("work", session))?.live).toBe(true);
  expect(w.received.filter((m) => m.type === "stop")).toEqual([]);
  expect(w.closed()?.code).toBe(CLOSE.unknown);
  await w.database.close();
});
