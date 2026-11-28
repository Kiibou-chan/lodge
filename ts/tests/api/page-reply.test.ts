import { expect, test } from "bun:test";
import { type OnlineMachine, stampOf } from "#app";
import { frame, parseThread, parseToRunner, type ToRunner } from "#core";
import { linkPair } from "../core/link-pair.ts";
import { type Node, page } from "./page-dom.ts";
import { failure, flush, LAPTOP, result, runnerWorld } from "./runner-world.ts";

const DESK = "m-desk00";

// A runner world whose runners are registered machines: the laptop `laptop`'s, the desk ada's.
async function replyWorld(laptop = "ada") {
  const w = await runnerWorld();
  const now = stampOf(w.clock.now());
  for (const [id, who] of [
    [LAPTOP, laptop],
    [DESK, "ada"],
  ] as const) {
    await w.accounts.issueMachineCode(`hash-${id}`, "desk", "2999-01-01T00:00:00+00:00");
    await w.accounts.spendMachineCode(`hash-${id}`, now, () => ({
      machine: { id, person: who, label: "desk", registered: now, revoked: null },
      keys: { server: "s", check: "c" },
    }));
  }
  async function launched(agent = "claude-code") {
    const { session } = await result<{ session: string }>(w.launch(agent));
    const placement = await w.runners.placements.ofSession("work", session);
    if (placement === null) throw new Error("not placed");
    return { session, thread: placement.thread };
  }
  async function messages(thread: string) {
    const store = w.options.projects.storeFor("work", { kind: "person", name: "ada" });
    const row = (await store.workThreads()).find((r) => r.id === thread);
    const [tree] = await store.trees();
    const parsed = parseThread("thread", row?.text ?? "", tree?.people ?? new Set(), "work items");
    return parsed.kind === "thread" ? parsed.messages.map((m) => [m.by, m.text]) : [];
  }
  // A second runner link, for a machine other than the world's own; it answers a cloud start.
  async function attach(id: string, who: string) {
    const agents = { "claude-code": "default", cloud: "" } as const;
    const machine: OnlineMachine = { id, person: who, label: "desk", live: 0, agents };
    const pair = linkPair();
    const received: ToRunner[] = [];
    pair.a.join(w.runners.hub.attach(machine, pair.a, async () => true));
    pair.b.join({
      message(text) {
        const parsed = parseToRunner(text);
        if (parsed.kind !== "parsed") return;
        received.push(parsed.message);
        if (parsed.message.type === "start")
          pair.b.send(
            frame({
              type: "started",
              session: parsed.message.session,
              mode: "",
              cloud: "session_01abc",
            }),
          );
      },
      closed() {},
    });
    pair.b.send(frame({ type: "hello", version: "0.3.0", live: [], agents, key: "a".repeat(64) }));
    await flush();
    return { received, close: () => pair.b.close(1000, "gone") };
  }
  const says = () => w.received.filter((m) => m.type === "say");
  return { ...w, launched, messages, attach, says };
}

test("the_page_reply_reaches_the_session_and_its_answer_returns_to_the_thread", async () => {
  const w = await replyWorld();
  await w.connect();
  const { session, thread } = await w.launched();
  const { byId, sent } = await page(w);
  const line = byId("sessions");
  const label = line.find("Reply") as Node;
  expect(label.parent?.find("Send")?.type).toBe("submit");
  (label.children[0] as Node).value = "Use the second parser.";
  await label.parent?.fire("submit");
  expect(byId("status").textContent).toBe(
    `Your reply is in the thread of session ${session}; it reaches the session when its runner is connected.`,
  );
  expect(sent.find(([op]) => op === "page-reply")?.[1]).toEqual({
    project: "work",
    thread,
    text: "Use the second parser.",
  });
  expect(w.says()).toMatchObject([{ session, text: "Use the second parser.", cloud: null }]);
  w.send({ type: "reply", session, text: "Switched to the second parser." });
  await flush();
  expect((await w.messages(thread)).slice(-2)).toEqual([
    ["ada", "Use the second parser."],
    [session, "Switched to the second parser."],
  ]);
  await w.database.close();
});
test("page_reply_refuses_an_agent_token_and_a_cross_origin_request", async () => {
  const w = await replyWorld();
  await w.connect();
  const { thread } = await w.launched();
  const body = { project: "work", thread, text: "Hello." };
  expect((await failure(w.fetch(w.request("page-reply", body)))).status).toBe(403);
  const crossing = w.request("page-reply", body, null);
  crossing.headers.set("Cookie", "lodge_session=synthetic-session");
  crossing.headers.set("Origin", "https://elsewhere.test");
  expect((await failure(w.fetch(crossing))).status).toBe(403);
  expect(w.says()).toEqual([]);
  await w.database.close();
});
test("page_reply_refuses_the_thread_of_a_session_on_another_person_s_machine", async () => {
  const w = await replyWorld("bea");
  await w.connect();
  const { thread } = await w.launched();
  expect(
    (await failure(w.call("page-reply", { project: "work", thread, text: "Hi." }))).error,
  ).toEqual({
    kind: "not-found",
    message: `${thread} is not the thread of a live session of yours`,
  });
  expect(w.says()).toEqual([]);
  const { byId } = await page(w);
  expect(byId("sessions").lines()).toContain("Stop");
  expect(byId("sessions").find("Reply")).toBeUndefined();
  await w.database.close();
});
test("page_reply_refuses_a_member_who_is_not_one_of_the_project_s_people", async () => {
  const w = await replyWorld();
  await w.connect();
  const { thread } = await w.launched();
  await w.database.db
    .updateTable("members")
    .set({ role: "member" })
    .where("project", "=", "work")
    .where("person", "=", "ada")
    .execute();
  expect(
    (await failure(w.call("page-reply", { project: "work", thread, text: "Hi." }))).error,
  ).toEqual({
    kind: "not-found",
    message: `${thread} is not the thread of a live session of yours`,
  });
  await w.database.close();
});
test("page_reply_refuses_a_thread_of_no_live_session_and_text_over_256_kib_or_blank", async () => {
  const w = await replyWorld();
  await w.connect();
  const { session, thread } = await w.launched();
  const refusal = async (body: Record<string, unknown>) =>
    (await failure(w.call("page-reply", { project: "work", ...body }))).error;
  expect(await refusal({ thread: "q-cccccc", text: "Hello." })).toMatchObject({
    message: "q-cccccc is not the thread of a live session of yours",
  });
  expect(await refusal({ thread, text: "x".repeat(256 * 1024 + 1) })).toMatchObject({
    message: "a reply to a session holds at most 256 KiB",
  });
  expect(await refusal({ thread, text: " \n" })).toMatchObject({
    message: "a reply to a session needs some text",
  });
  await result(w.call("session-stop", { project: "work", session }));
  expect(await refusal({ thread, text: "Too late." })).toMatchObject({
    message: `${thread} is not the thread of a live session of yours`,
  });
  expect(w.says()).toEqual([]);
  await w.database.close();
});
test("a_cloud_follow_up_carries_the_cloud_id_and_a_second_runner_s_welcome_sends_a_waiting_one", async () => {
  const w = await replyWorld();
  const desk = await w.attach(DESK, "ada");
  const { thread } = await w.launched("cloud");
  await result(w.call("page-reply", { project: "work", thread, text: "First." }));
  expect(desk.received.filter((m) => m.type === "say")).toMatchObject([
    { text: "First.", cloud: "session_01abc" },
  ]);
  desk.close();
  await flush();
  await result(w.call("page-reply", { project: "work", thread, text: "Second." }));
  expect(w.says()).toEqual([]);
  await w.connect();
  expect(w.says()).toMatchObject([
    { text: "First.", cloud: "session_01abc" },
    { text: "Second.", cloud: "session_01abc" },
  ]);
  await w.database.close();
});
test("a_reply_sent_before_the_runner_answered_the_start_is_sent_again_after_it", async () => {
  const w = await replyWorld();
  await w.connect();
  w.answerWith(() => null);
  const launching = w.launch();
  await flush();
  const start = w.received.find((m) => m.type === "start");
  if (start?.type !== "start") throw new Error("no start sent");
  const thread = (await w.runners.placements.ofSession("work", start.session))?.thread;
  await result(w.call("page-reply", { project: "work", thread, text: "Early." }));
  w.send({ type: "started", session: start.session, mode: "default", cloud: null });
  await result(launching);
  expect(w.says().map((m) => m.type === "say" && m.text)).toEqual(["Early.", "Early."]);
  await w.database.close();
});
test("a_reply_is_stored_cleaned_and_a_declined_one_is_sent_again_at_the_session_s_next_reply_frame_even_a_blank_one", async () => {
  const w = await replyWorld();
  await w.connect();
  const { session, thread } = await w.launched();
  await result(w.call("page-reply", { project: "work", thread, text: "One​‮." }));
  expect((await w.messages(thread)).at(-1)).toEqual(["ada", "One."]);
  const said = w.says()[0];
  if (said?.type !== "say") throw new Error("no say sent");
  w.send({ type: "declined", session, upTo: said.upTo });
  await flush();
  w.send({ type: "reply", session, text: " " });
  await flush();
  expect(w.says().map((m) => m.type === "say" && m.text)).toEqual(["One.", "One."]);
  await w.database.close();
});
