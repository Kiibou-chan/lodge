import { expect, test } from "bun:test";
import { REFUSALS, RUNNER_ENDS, type Start } from "#core";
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
  w.send({ type: "exited", session, code: 0, reason: null });
  await flush();
  w.send({ type: "reply", session, text: "One more thing" });
  await flush();
  expect(await threadText(w, session)).not.toContain("One more thing");
  await w.database.close();
});
// The person's waiting list and the project's open threads, as she would read them.
async function listed(w: Awaited<ReturnType<typeof runnerWorld>>) {
  return {
    waiting: await result(w.call("waiting-across")),
    threads: await result(w.call("threads", { project: "work" })),
  };
}
async function unauthorised(w: Awaited<ReturnType<typeof runnerWorld>>, token: string) {
  const request = w.request("session-show", { project: "work", session: "r-000000" }, token);
  return (await w.fetch(request)).status === 401;
}
test("a_refused_start_leaves_her_lists_as_before_and_its_token_revoked", async () => {
  const w = await runnerWorld();
  await w.connect();
  w.answerWith((start) => ({ type: "refused", session: start.session, reason: "busy" }));
  const before = await listed(w);
  const answer = await result<{ kind: string; why: string }>(w.launch());
  const start = w.received.find((m): m is Start => m.type === "start");
  const why = `session ${start?.session} never started: the runner refused it (busy: ${REFUSALS.busy})`;
  expect(answer).toEqual({ kind: "refused", why });
  expect(await listed(w)).toEqual(before);
  expect((await w.runners.placements.ofSession("work", start?.session ?? ""))?.live).toBe(false);
  expect(await unauthorised(w, start?.token ?? "")).toBe(true);
  const placed = await w.runners.placements.ofSession("work", start?.session ?? "");
  const thread = JSON.stringify(
    await result(w.call("thread", { project: "work", ref: placed?.thread })),
  );
  expect(thread).toContain(why);
  await w.database.close();
});
// The start's answer waits START_MS, 90 s; a pong after the first millisecond keeps the link
// inside SILENCE_MS, also 90 s, so only the start times out.
test("a_start_the_runner_never_answered_is_torn_down_and_its_late_frames_dropped", async () => {
  const w = await runnerWorld();
  await w.connect();
  w.answerWith(() => null);
  const before = await listed(w);
  const launching = w.launch();
  while (!w.received.some((m) => m.type === "start")) await flush();
  w.timers.advance(1);
  w.send({ type: "pong" });
  await flush();
  w.timers.advance(89_999);
  const answer = await result<{ kind: string; why: string }>(launching);
  const start = w.received.find((m): m is Start => m.type === "start");
  const session = start?.session ?? "";
  expect(answer).toEqual({
    kind: "refused",
    why: `session ${session} never started: the runner did not answer its start`,
  });
  expect(w.received).toContainEqual({ type: "stop", session });
  expect((await w.runners.placements.ofSession("work", session))?.live).toBe(false);
  expect(await unauthorised(w, start?.token ?? "")).toBe(true);
  expect(await listed(w)).toEqual(before);
  w.send({ type: "started", session, mode: "default", cloud: null });
  w.send({ type: "reply", session, text: "Started late" });
  for (let i = 0; i < 5; i++) await flush();
  expect(await threadText(w, session)).not.toContain("Started late");
  expect(await threadText(w, session)).toContain(
    `session ${session} never started: the runner did not answer its start`,
  );
  await w.database.close();
});
test("an_exited_reason_reaches_the_sessions_list_through_the_one_printer", async () => {
  const w = await runnerWorld();
  await w.connect();
  const first = await result<Started>(w.launch());
  const second = await result<Started>(w.launch());
  const exited = { type: "exited", code: 1 } as const;
  w.send({ ...exited, session: first.session, reason: { by: "agent", text: "Out of credit" } });
  w.send({ ...exited, session: second.session, reason: { by: "runner", code: "silent" } });
  for (let i = 0; i < 5; i++) await flush();
  const { sessions } = await result<{ sessions: { session: string; whyEnded: string }[] }>(
    w.call("sessions", { project: "work" }),
  );
  const why = new Map(sessions.map((s) => [s.session, s.whyEnded]));
  expect(why.get(first.session)).toBe('why it ended, in the agent\'s own words: "Out of credit"');
  expect(why.get(second.session)).toBe(`why it ended, in lodge's words: ${RUNNER_ENDS.silent}`);
  await w.database.close();
});
