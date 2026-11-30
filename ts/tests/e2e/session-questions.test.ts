import { afterAll, expect, test } from "bun:test";
import { hasHidden, splitLines } from "#core";
import { cleanupProjects, project } from "./project.ts";
import { initialise } from "./support.ts";

afterAll(cleanupProjects);

test("a_sessions_question_goes_through_the_list_and_a_held_answer_back_to_it", async () => {
  const p = await project();
  await initialise(p);
  const task = (await p.run("task", "new", "Draw the form")).out.split(" ")[1] ?? "";
  await p.run("task", "step", task, "sketch");
  const s = await p.startSession(task, "claude-code");
  const env = { LODGE_TOKEN: s.token, LODGE_SESSION: s.id };
  const question = p.draft("question.txt", "One column or two?\n");
  const options = p.draft("options.txt", "One column\n\nTwo columns\n");
  const asked = await p.runWith(
    env,
    "session",
    "ask",
    "--by",
    "planner",
    "--options",
    options,
    question,
  );
  expect([asked.code, asked.err]).toEqual([0, ""]);
  const thread = asked.out.split(" ")[1] ?? "";
  expect(asked.out).toBe(`asked ${thread} on ${task}\n`);
  const none = await p.runWith(env, "session", "messages");
  expect([none.code, none.err]).toEqual([0, ""]);
  expect(none.out).toMatch(/^no new messages\nnext: lodge session messages --after \d+\n$/u);
  const listed = (await p.waitingAcross()).filter((item) => item["thread"] === thread);
  expect(listed).toEqual([
    expect.objectContaining({
      project: "work",
      kind: "thread",
      question: "One column or two?",
      options: ["One column", "Two columns"],
      about: { id: task, title: "Draw the form" },
      task: { id: task, title: "Draw the form", step: "sketch" },
      session: s.id,
      by: "planner",
    }),
  ]);
  const answer = p.draft("answer.txt", "Two columns.\n");
  const held = await p.run(
    "reply",
    thread,
    "--by",
    "author",
    "--where",
    "chat",
    "--when",
    "2026-11-28 10:00",
    answer,
  );
  expect([held.code, held.err]).toEqual([0, ""]);
  const row = (await p.waitingAcross()).find((item) => item["state"] === "flagged");
  const seq = Number(row?.["held"]);
  const immediate = (await p.runWith(env, "session", "messages")).out;
  expect(immediate).toContain("  Two columns.\n");
  await p.confirmMessage(seq);
  const before = /--after (\d+)$/u.exec(immediate.trim())?.[1] ?? "0";
  const delivered = await p.runWith(env, "session", "messages", "--after", before);
  const lines = splitLines(delivered.out);
  expect(lines[0]).toMatch(
    new RegExp(`^${thread} on ${task} · open · #\\d+ · author at [^,]+, held list$`, "u"),
  );
  expect(lines[1]).toBe("  I confirm message 2, written for me by agent.");
  const next = Number(/--after (\d+)$/u.exec(lines.at(-1) ?? "")?.[1]);
  expect((await p.runWith(env, "session", "messages", "--after", String(next))).out).toBe(
    `no new messages\nnext: lodge session messages --after ${next}\n`,
  );
});
test("session_messages_prints_a_reply_cleaned_as_a_thread_is", async () => {
  const p = await project();
  await initialise(p);
  const task = (await p.run("task", "new", "Draw the form")).out.split(" ")[1] ?? "";
  const s = await p.startSession(task, "claude-code");
  const env = { LODGE_TOKEN: s.token, LODGE_SESSION: s.id };
  const asked = await p.runWith(
    env,
    "session",
    "ask",
    "--by",
    "planner",
    p.draft("q.txt", "Which?\n"),
  );
  const thread = asked.out.split(" ")[1] ?? "";
  const hostile = p.draft("a.txt", "red\u001b[31m \u202eevil tag\u{e0041} cr\rafter\n");
  const replied = await p.run("reply", thread, "--by", "coder\u202e", hostile);
  expect([replied.code, replied.err]).toEqual([0, ""]);
  const delivered = await p.runWith(env, "session", "messages");
  const lines = delivered.out.split("\n");
  expect(lines.filter(hasHidden)).toEqual([]);
  expect(lines[0]).toMatch(
    new RegExp(`^${thread} on ${task} · open · #\\d+ · coder at [^,]+$`, "u"),
  );
  expect(lines.slice(1, 3)).toEqual(["  red[31m evil tag cr", "  after"]);
});
test("session_ask_and_messages_refuse_a_project_token_and_a_bad_cursor", async () => {
  const p = await project();
  await initialise(p);
  const question = p.draft("question.txt", "Which?\n");
  expect(await p.run("session", "ask", "--by", "planner", question)).toEqual({
    code: 2,
    out: "",
    err: "lodge: only a session's token asks and reads messages as the session\n",
  });
  const bad = await p.run("session", "messages", "--after", "x");
  expect([bad.code, bad.out]).toEqual([2, ""]);
  expect(bad.err).toContain("argument --after: a whole number of at least 0");
  const missing = await p.run("session", "ask", question);
  expect([missing.code, missing.out]).toEqual([2, ""]);
  expect(missing.err).toContain("the following arguments are required: --by");
});
