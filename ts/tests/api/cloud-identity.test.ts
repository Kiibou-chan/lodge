import { expect, test } from "bun:test";
import { parseThread } from "#core";
import { failure, flush, LAPTOP, result, runnerWorld } from "./runner-world.ts";

const CLOUD = "session_01abc";
const USAGE = { m: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } };

// A runner world whose laptop is ada's, connected with Claude Code and cloud, and calls made with
// the project token, as a cloud session's environment makes them.
async function cloudWorld() {
  const w = await runnerWorld();
  await w.register(LAPTOP, "ada");
  await w.connect();
  async function launched(agent: string) {
    const { session } = await result<{ session: string }>(w.launch(agent));
    const placement = await w.runners.placements.ofSession("work", session);
    if (placement === null) throw new Error("not placed");
    return { session, thread: placement.thread };
  }
  const token = (operation: string, body: Record<string, unknown>, secret?: string) =>
    w.fetch(w.request(operation, { project: "work", ...body }, secret ?? w.issued.secret));
  async function messages(thread: string) {
    const store = w.options.projects.storeFor("work", { kind: "person", name: "ada" });
    const row = (await store.workThreads()).find((r) => r.id === thread);
    const [tree] = await store.trees();
    const parsed = parseThread("thread", row?.text ?? "", tree?.people ?? new Set(), "work items");
    return parsed.kind === "thread" ? parsed.messages.map((m) => [m.by, m.text]) : [];
  }
  const says = () => w.received.filter((m) => m.type === "say");
  return { ...w, launched, token, messages, says };
}
const NARROWED = {
  kind: "forbidden",
  message:
    "a project token reports on a session lodge launched only while it runs in the cloud; a local session reports with its own token",
};

test("a_project_token_reports_on_a_launched_session_only_while_it_runs_in_the_cloud", async () => {
  const w = await cloudWorld();
  const cloud = await w.launched("cloud");
  const local = await w.launched("claude-code");
  expect(
    await result<{ status: string }>(
      w.token("session-status", { session: cloud.session, status: "running" }),
    ),
  ).toMatchObject({ status: "running" });
  for (const [operation, body] of [
    ["session-status", { status: "running" }],
    ["session-steps", { steps: [] }],
    ["session-heartbeat", {}],
    ["session-usage", { claudeSession: null, usage: USAGE }],
  ] as const)
    expect(await failure(w.token(operation, { session: local.session, ...body }))).toEqual({
      status: 403,
      error: NARROWED,
    });
  await result(w.call("session-stop", { project: "work", session: cloud.session }));
  expect(
    await failure(w.token("session-status", { session: cloud.session, status: "late" })),
  ).toEqual({ status: 403, error: NARROWED });
  await w.database.close();
});

test("a_person_a_session_token_and_a_project_token_on_a_session_recorded_by_hand_report_as_before", async () => {
  const w = await cloudWorld();
  const local = await w.launched("claude-code");
  await result(w.call("session-status", { project: "work", session: local.session, status: "x" }));
  const byHand = await result<{ session: { id: string }; token: string }>(
    w.token("session-start", { task: w.task, agent: "claude-code" }),
  );
  const own = { session: byHand.session.id, status: "running" };
  await result(w.token("session-status", own, byHand.token));
  await result(w.token("session-status", own));
  await w.database.close();
});

test("usage_with_no_session_lands_on_the_cloud_session_its_claude_session_names", async () => {
  const w = await cloudWorld();
  const cloud = await w.launched("cloud");
  const run = await result<{ id: string; usage: unknown[] }>(
    w.token("session-usage", { session: null, claudeSession: CLOUD, usage: USAGE }),
  );
  expect(run.id).toBe(cloud.session);
  expect(run.usage).toMatchObject([{ claudeSession: CLOUD, usage: USAGE }]);
  for (const claudeSession of ["session_zzz", null])
    expect(
      await failure(w.token("session-usage", { session: null, claudeSession, usage: USAGE })),
    ).toEqual({
      status: 404,
      error: {
        kind: "not-found",
        message:
          "no live cloud session of this project has that Claude Code session ID; name the session instead",
      },
    });
  await w.database.close();
});

test("a_session_reply_for_a_claude_session_with_no_live_cloud_placement_is_refused", async () => {
  const w = await cloudWorld();
  const local = await w.launched("claude-code");
  const none = {
    status: 404,
    error: {
      kind: "not-found",
      message: "no live cloud session of this project has that Claude Code session ID",
    },
  };
  expect(await failure(w.token("session-reply", { claudeSession: CLOUD, text: "Hi." }))).toEqual(
    none,
  );
  const cloud = await w.launched("cloud");
  await result(w.call("session-stop", { project: "work", session: cloud.session }));
  expect(await failure(w.token("session-reply", { claudeSession: CLOUD, text: "Hi." }))).toEqual(
    none,
  );
  expect(
    await failure(w.token("session-reply", { claudeSession: `${local.session}\n`, text: "Hi." })),
  ).toEqual({
    status: 400,
    error: {
      kind: "usage",
      message:
        "session-reply: claudeSession must be a cloud session ID, session_ and up to 64 letters and digits",
    },
  });
  await w.database.close();
});

test("the_cloud_reply_is_one_thread_message_by_the_session_cleaned_and_never_relayed", async () => {
  const w = await cloudWorld();
  const cloud = await w.launched("cloud");
  const before = w.says().length;
  expect(
    await result(w.token("session-reply", { claudeSession: CLOUD, text: "Done​‮.\n\nNext." })),
  ).toEqual({ session: cloud.session });
  await flush();
  expect((await w.messages(cloud.thread)).slice(1)).toEqual([[cloud.session, "Done.\n\nNext."]]);
  expect(w.says()).toHaveLength(before);
  const big = "x".repeat(256 * 1024 + 1);
  await result(w.token("session-reply", { claudeSession: CLOUD, text: big }));
  expect((await w.messages(cloud.thread)).at(-1)).toEqual([
    cloud.session,
    "lodge left out a reply of 262145 bytes, since a reply holds at most 256 KiB.",
  ]);
  await result(w.token("session-reply", { claudeSession: CLOUD, text: " \n" }));
  expect(await w.messages(cloud.thread)).toHaveLength(3);
  await w.database.close();
});

test("session_reply_refuses_a_person_a_session_token_and_a_chosen_thread", async () => {
  const w = await cloudWorld();
  const cloud = await w.launched("cloud");
  const byHand = await result<{ token: string }>(
    w.token("session-start", { task: w.task, agent: "claude-code" }),
  );
  const body = { claudeSession: CLOUD, text: "As someone else." };
  const only = {
    kind: "forbidden",
    message: "only a cloud session's hook sends a session-reply, with its project token",
  };
  expect(await failure(w.call("session-reply", { project: "work", ...body }))).toEqual({
    status: 403,
    error: only,
  });
  expect(await failure(w.token("session-reply", body, byHand.token))).toEqual({
    status: 403,
    error: only,
  });
  expect((await failure(w.token("session-reply", { ...body, thread: cloud.thread }))).status).toBe(
    400,
  );
  expect(await w.messages(cloud.thread)).toHaveLength(1);
  await w.database.close();
});

test("a_declined_cloud_follow_up_is_sent_again_after_the_cloud_reply_even_a_blank_one", async () => {
  const w = await cloudWorld();
  const cloud = await w.launched("cloud");
  await result(w.call("page-reply", { project: "work", thread: cloud.thread, text: "Go on." }));
  const said = w.says()[0];
  if (said?.type !== "say") throw new Error("no say sent");
  expect(said).toMatchObject({ session: cloud.session, cloud: CLOUD, text: "Go on." });
  w.send({ type: "declined", session: cloud.session, upTo: said.upTo });
  await flush();
  await result(w.token("session-reply", { claudeSession: CLOUD, text: " " }));
  await flush();
  expect(w.says().map((m) => m.type === "say" && m.text)).toEqual(["Go on.", "Go on."]);
  await w.database.close();
});
