import { expect, test } from "bun:test";
import { storedReply } from "./person-fixtures.ts";
import { world } from "./world.ts";

type World = Awaited<ReturnType<typeof world>>;
async function as(w: World, operation: string, body: Record<string, unknown>, secret?: string) {
  const r = await w.fetch(
    w.request(operation, { project: "work", ...body }, secret ?? w.issued.secret),
  );
  return { status: r.status, answer: (await r.json()) as Record<string, unknown> };
}
async function ok(w: World, operation: string, body: Record<string, unknown>, secret?: string) {
  const r = await as(w, operation, body, secret);
  expect(r.status, JSON.stringify(r.answer)).toBe(200);
  return r.answer["result"] as Record<string, unknown>;
}
async function person(w: World, operation: string, body: Record<string, unknown>) {
  const r = await w.asPerson(operation, { project: "work", ...body });
  const answer = (await r.json()) as Record<string, unknown>;
  expect(r.status, JSON.stringify(answer)).toBe(200);
  return answer["result"];
}
async function ready() {
  const w = await world();
  const task = (await ok(w, "task-new", { title: "Draw the form" }))["id"] as string;
  const started = await ok(w, "session-start", { task, agent: "claude-code" });
  const id = (started["session"] as { id: string }).id;
  return { w, task, session: { id, token: started["token"] as string } };
}
type Delivered = { messages: Record<string, unknown>[]; cursor: number };
async function messages(w: World, token: string, after?: number) {
  return (await ok(
    w,
    "session-messages",
    after === undefined ? {} : { after },
    token,
  )) as unknown as Delivered;
}
const ask = (extra: Record<string, unknown> = {}) => ({
  by: "planner",
  text: "Which layout?",
  ...extra,
});

test("a_session_asks_on_its_task_as_itself_with_its_options", async () => {
  const { w, task, session } = await ready();
  const asked = await ok(w, "session-ask", ask({ options: ["One column", "Two"] }), session.token);
  const thread = (asked["ids"] as string[])[0] ?? "";
  expect(asked["about"]).toBe(task);
  const row = await w.database.db
    .selectFrom("work_threads")
    .select(["about", "session", "options"])
    .where("id", "=", thread)
    .executeTakeFirstOrThrow();
  expect(row).toEqual({
    about: task,
    session: session.id,
    options: JSON.stringify(["One column", "Two"]),
  });
  const shown = (await ok(w, "thread", { ref: thread })) as {
    thread: { raises: string; messages: { by: string }[] };
  };
  expect(shown.thread.raises).toBe("question");
  expect(shown.thread.messages.map((m) => m.by)).toEqual(["planner"]);
  await w.database.close();
});

test("only_a_sessions_own_token_asks_and_reads_messages", async () => {
  const { w } = await ready();
  const refusal = {
    status: 403,
    answer: {
      error: {
        kind: "forbidden",
        message: "only a session's token asks and reads messages as the session",
      },
    },
  };
  expect(await as(w, "session-ask", ask())).toEqual(refusal);
  expect(await as(w, "session-messages", {})).toEqual(refusal);
  const r = await w.asPerson("session-ask", { project: "work", ...ask() });
  expect(r.status).toBe(403);
  await w.database.close();
});

test("a_sessions_options_are_bounded_and_cleaned", async () => {
  const { w, session } = await ready();
  const usage = async (options: unknown) =>
    (await as(w, "session-ask", ask({ options }), session.token)).answer;
  expect(await usage(Array.from({ length: 11 }, (_, i) => `Option ${i}`))).toEqual({
    error: { kind: "usage", message: "a question offers at most 10 options" },
  });
  expect(await usage(["x".repeat(201)])).toEqual({
    error: { kind: "usage", message: "an option is at most 200 characters" },
  });
  expect(await usage(["‮\u0007 "])).toEqual({
    error: { kind: "usage", message: "an option must not be empty" },
  });
  expect(await usage(["Yes", " Yes"])).toEqual({
    error: { kind: "usage", message: "the options must differ: Yes is given twice" },
  });
  expect(await usage("Yes")).toEqual({
    error: { kind: "usage", message: "session-ask: options must be a list of strings" },
  });
  const asked = await ok(w, "session-ask", ask({ options: ["⁧Yes⁩", "N\u0000o"] }), session.token);
  const row = await w.database.db
    .selectFrom("work_threads")
    .select("options")
    .where("id", "=", (asked["ids"] as string[])[0] ?? "")
    .executeTakeFirstOrThrow();
  expect(row.options).toBe(JSON.stringify(["Yes", "No"]));
  await w.database.close();
});

test("a_session_asks_in_its_own_role_never_as_a_person", async () => {
  const { w, session } = await ready();
  expect(await as(w, "session-ask", ask({ by: "ada" }), session.token)).toEqual({
    status: 400,
    answer: {
      error: { kind: "usage", message: "a session asks in its own role, not as ada" },
    },
  });
  expect(await w.database.db.selectFrom("held").selectAll().execute()).toEqual([]);
  await w.database.close();
});

test("messages_answer_replies_to_the_sessions_questions_after_the_cursor", async () => {
  const { w, task, session } = await ready();
  const other = await ok(w, "session-start", { task, agent: "codex" });
  const otherToken = other["token"] as string;
  const mine = ((await ok(w, "session-ask", ask(), session.token))["ids"] as string[])[0] ?? "";
  const theirs = ((await ok(w, "session-ask", ask(), otherToken))["ids"] as string[])[0] ?? "";
  const byProject = (
    (await ok(w, "ask", { ref: task, raises: "question", ...ask() }))["ids"] as string[]
  )[0];
  expect(await messages(w, session.token)).toMatchObject({ messages: [] });
  await ok(w, "reply", { thread: mine, by: "planner", text: "Still open." }, session.token);
  await ok(w, "reply", { thread: mine, by: "coordinator", text: "Two columns." });
  for (const thread of [theirs, byProject])
    await ok(w, "reply", { thread, by: "coordinator", text: "Not yours." });
  const first = await messages(w, session.token);
  expect(first.messages).toEqual([
    {
      thread: mine,
      about: task,
      seq: expect.any(Number),
      by: "coordinator",
      when: expect.any(String),
      where: null,
      text: "Two columns.",
      state: "open",
    },
  ]);
  expect(first.cursor).toBe(first.messages[0]?.["seq"] as number);
  expect(await messages(w, session.token, first.cursor)).toEqual({
    messages: [],
    cursor: first.cursor,
  });
  await ok(w, "close", { thread: mine, by: "coordinator", text: "Done." });
  const next = await messages(w, session.token, first.cursor);
  expect(next.messages.map((m) => [m["text"], m["state"]])).toEqual([["Done.", "closed"]]);
  expect(next.cursor).toBeGreaterThan(first.cursor);
  await w.database.close();
});

test("a_held_reply_reaches_the_session_only_once_the_person_approves_it", async () => {
  const { w, session } = await ready();
  const thread =
    (
      (await ok(w, "session-ask", ask({ options: ["A", "B"] }), session.token))["ids"] as string[]
    )[0] ?? "";
  const answer = { thread, by: "ada", where: "chat", text: "B, please." };
  const held = (await storedReply(w, answer)).held as number;
  const declined = (await storedReply(w, { ...answer, text: "A." })).held as number;
  expect((await messages(w, session.token)).messages).toEqual([]);
  await person(w, "decline", { seq: declined, reason: "not my words" });
  expect((await messages(w, session.token)).messages).toEqual([]);
  await person(w, "approve", { seq: held });
  const delivered = await messages(w, session.token);
  expect(delivered.messages.map((m) => [m["by"], m["where"], m["text"]])).toEqual([
    ["ada", "chat", "B, please."],
  ]);
  await w.database.close();
});

test("messages_refuse_a_cursor_that_is_not_a_whole_number", async () => {
  const { w, session } = await ready();
  for (const after of [-1, 1.5, "3"])
    expect(await as(w, "session-messages", { after }, session.token)).toEqual({
      status: 400,
      answer: {
        error: {
          kind: "usage",
          message: "session-messages: after must be a whole number of at least 0",
        },
      },
    });
  await w.database.close();
});

test("an_option_loses_every_control_format_and_variation_character", async () => {
  const { w, session } = await ready();
  const options = [
    "Ye\u200bs",
    "No\u00ad",
    "\ufeffMaybe",
    "Later\u{e0041}",
    "Never\ufe0f",
    "Soon\u{e0100}",
  ];
  await ok(w, "session-ask", ask({ options }), session.token);
  const row = await w.database.db
    .selectFrom("work_threads")
    .select("options")
    .executeTakeFirstOrThrow();
  expect(row.options).toBe(JSON.stringify(["Yes", "No", "Maybe", "Later", "Never", "Soon"]));
  expect(
    (await as(w, "session-ask", ask({ options: ["Yes", "Ye\u200bs"] }), session.token)).answer,
  ).toEqual({
    error: { kind: "usage", message: "the options must differ: Yes is given twice" },
  });
  await w.database.close();
});

test("an_option_on_several_lines_is_one_line_through_the_one_cleaner", async () => {
  const { w, session } = await ready();
  const options = ["One\ntwo", "Tab\there", "Up\u2028date", "End\u2029"];
  await ok(w, "session-ask", ask({ options }), session.token);
  const row = await w.database.db
    .selectFrom("work_threads")
    .select("options")
    .executeTakeFirstOrThrow();
  expect(row.options).toBe(JSON.stringify(["One two", "Tab here", "Up date", "End"]));
  await w.database.close();
});

test("a_cursor_taken_before_an_approval_delivers_the_approved_reply_once", async () => {
  const { w, session } = await ready();
  const thread = ((await ok(w, "session-ask", ask(), session.token))["ids"] as string[])[0];
  const held = (
    await storedReply(w, { thread: thread ?? "", by: "ada", where: "chat", text: "Two." })
  ).held;
  const before = (await messages(w, session.token)).cursor;
  const other = (await ok(w, "task-new", { title: "Other" }))["id"];
  await ok(w, "ask", { ref: other, raises: "question", by: "planner", text: "Elsewhere?" });
  await person(w, "approve", { seq: held });
  const after = await messages(w, session.token, before);
  expect(after.messages.map((m) => m["text"])).toEqual(["Two."]);
  expect((await messages(w, session.token, after.cursor)).messages).toEqual([]);
  await w.database.close();
});

test("two_held_replies_approved_out_of_order_are_each_delivered_once", async () => {
  const { w, session } = await ready();
  const thread = ((await ok(w, "session-ask", ask(), session.token))["ids"] as string[])[0];
  const reply = async (text: string) =>
    (await storedReply(w, { thread: thread ?? "", by: "ada", where: "chat", text })).held;
  const first = await reply("first held");
  const second = await reply("second held");
  const before = (await messages(w, session.token)).cursor;
  await person(w, "approve", { seq: second });
  const one = await messages(w, session.token, before);
  expect(one.messages.map((m) => m["text"])).toEqual(["second held"]);
  await person(w, "approve", { seq: first });
  const two = await messages(w, session.token, one.cursor);
  expect(two.messages.map((m) => m["text"])).toEqual(["first held"]);
  expect((await messages(w, session.token, before)).messages.map((m) => m["text"])).toEqual([
    "second held",
    "first held",
  ]);
  await w.database.close();
});
