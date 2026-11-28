import { expect, test } from "bun:test";
import type { Start } from "#core";
import { flush, result, runnerWorld } from "./runner-world.ts";

type Started = { kind: "started"; session: string };

async function threadText(w: Awaited<ReturnType<typeof runnerWorld>>, session: string) {
  const placed = await w.runners.placements.ofSession("work", session);
  if (!placed) throw new Error(`no placement for ${session}`);
  return JSON.stringify(await result(w.call("thread", { project: "work", ref: placed.thread })));
}

test("a_reply_of_a_session_whose_run_ended_is_written_until_its_exit", async () => {
  const w = await runnerWorld();
  await w.connect();
  const { session } = await result<Started>(w.launch());
  const token = w.received.find((m): m is Start => m.type === "start")?.token ?? "";
  const end = w.request("session-end", { project: "work", session, claudeSession: null }, token);
  expect((await w.fetch(end)).status).toBe(200);
  w.send({ type: "reply", session, text: "The parser is fixed" });
  await flush();
  expect(await threadText(w, session)).toContain("The parser is fixed");
  w.send({ type: "exited", session, code: 0 });
  await flush();
  w.send({ type: "reply", session, text: "One more thing" });
  await flush();
  expect(await threadText(w, session)).not.toContain("One more thing");
  await w.database.close();
});
test("a_start_the_runner_never_answered_ends_its_run_and_a_late_reply_before_its_exit_is_written", async () => {
  const w = await runnerWorld();
  await w.connect();
  w.answerWith(() => null);
  const launching = w.launch();
  while (!w.received.some((m) => m.type === "start")) await flush();
  w.timers.advance(1);
  w.send({ type: "pong" });
  await flush();
  w.timers.advance(89_999);
  const answer = await result<{ kind: string; why: string }>(launching);
  const session = w.received.find((m): m is Start => m.type === "start")?.session ?? "";
  expect(answer).toEqual({
    kind: "refused",
    why: `the runner went away before it answered; session ${session} ended`,
  });
  expect((await w.runners.placements.ofSession("work", session))?.live).toBe(false);
  w.send({ type: "reply", session, text: "Started late" });
  for (let i = 0; i < 5; i++) await flush();
  expect(await threadText(w, session)).toContain("Started late");
  await w.database.close();
});
