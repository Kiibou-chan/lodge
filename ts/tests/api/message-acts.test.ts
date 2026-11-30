import { expect, test } from "bun:test";
import { agent, person, Role } from "#app";
import { Raises, threadPath } from "#core";
import { rebuild, SqliteSettings } from "#store";
import { draft, storedAdd } from "./person-fixtures.ts";
import { signed } from "./signed.ts";

type World = Awaited<ReturnType<typeof signed>>;
async function call(w: World, operation: string, body: Record<string, unknown>) {
  const response = await w.fetch(w.request(operation, { project: "work", ...body }));
  expect(response.status).toBe(200);
  return (await response.text().then(JSON.parse)).result;
}
async function record(w: World) {
  return (await call(w, "add", { drafts: [["d.md", draft("reviewer")]] })).ids[0];
}

test.each(["record", "work"])(
  "message_apply_confirm_and_reverse_are_stamped_once_on_%s_threads",
  async (kind) => {
    const w = await signed();
    try {
      const ref =
        kind === "record" ? await record(w) : (await call(w, "task-new", { title: "A task" })).id;
      const result = await call(w, "ask", {
        ref,
        raises: "question",
        by: "ada",
        text: "Keep it.",
        where: "chat",
      });
      const store = w.projects.storeFor("work", agent());
      const h = (await store.held())[0];
      if (!h) throw new Error("the message must have a flagged act");
      expect(h).toMatchObject({ kind: "act", state: "flagged", act: "message", person: "ada" });
      await rebuild(w.database);
      expect((await store.held())[0]).toEqual(h);
      const shown = (await (await w.call("held", { project: "work" })).text().then(JSON.parse))
        .result[0];
      expect(shown.status).toContain("sessions that read the earlier message are not undone");
      const approvals = await Promise.all(
        [1, 2].map(() => w.call("approve", { project: "work", seq: h.seq })),
      );
      expect(approvals.map((r) => r.status).sort()).toEqual([200, 409]);
      const confirmed = (await call(w, "thread", { ref: result.ids[0] })).thread;
      expect(confirmed.messages).toHaveLength(2);
      expect(confirmed.messages[0]).toMatchObject({ by: "agent", for: "ada", text: "Keep it." });
      expect(confirmed.messages[1]).toMatchObject({
        by: "ada",
        where: "held list",
        text: "I confirm message 1, written for me by agent.",
      });
      if (kind === "record")
        expect((await store.trees())[0].files.get(threadPath(confirmed.id))).toContain(
          "I confirm message 1, written for me by agent.",
        );
      const reply = await call(w, "reply", {
        thread: confirmed.id,
        by: "ada",
        text: "Go on.",
        where: "chat",
      });
      const empty = await w.fetch(
        w.request("reply", { project: "work", thread: confirmed.id, by: "reviewer", text: "" }),
      );
      expect(empty.status).toBe(400);
      await call(w, "close", { thread: confirmed.id, by: "reviewer" });
      const ordinary = await w.fetch(
        w.request("reply", {
          project: "work",
          thread: confirmed.id,
          by: "reviewer",
          text: "One more.",
        }),
      );
      expect(ordinary.status).toBe(400);
      expect(
        (
          await w.call("decline", {
            project: "work",
            seq: reply.held,
            reason: "I changed my mind.",
          })
        ).status,
      ).toBe(200);
      expect(
        (await w.call("decline", { project: "work", seq: reply.held, reason: "Again." })).status,
      ).toBe(404);
      const withdrawn = (await call(w, "thread", { ref: confirmed.id })).thread;
      expect(withdrawn.state).toBe("closed");
      expect(withdrawn.messages.at(-1)).toMatchObject({ by: "ada", where: "held list" });
      expect(withdrawn.messages.at(-1).text).toContain("Message 3");
      expect(withdrawn.messages.at(-1).text).toContain("withdrawn: I changed my mind.");
      const events = await w.database.db
        .selectFrom("events")
        .select(["kind", "actor"])
        .where("kind", "in", ["act-applied", "act-approved", "act-reversed"])
        .execute();
      expect(events.map((e) => e.kind).sort()).toEqual([
        "act-applied",
        "act-applied",
        "act-approved",
        "act-reversed",
      ]);
      expect(events.filter((e) => e.kind !== "act-applied").every((e) => e.actor === "ada")).toBe(
        true,
      );
      await rebuild(w.database);
      expect((await call(w, "thread", { ref: confirmed.id })).thread).toEqual(withdrawn);
      expect((await store.actHistory()).map((h) => h.state)).toEqual(["approved", "reversed"]);
    } finally {
      await w.database.close();
    }
  },
);

test("a_message_with_no_task_cannot_bypass_the_thread_rule_and_a_record_message_may_use_a_session_token", async () => {
  const w = await signed();
  try {
    const task = (await call(w, "task-new", { title: "Mine" })).id;
    const other = (await call(w, "task-new", { title: "Other" })).id;
    const session = await call(w, "session-start", { task, agent: "claude-code" });
    const ref = await record(w);
    const relay = async (ref: string, task: string | null) => {
      const response = await w.fetch(
        w.request(
          "relay",
          {
            project: "work",
            act: "message",
            person: "ada",
            task,
            words: "Yes.",
            where: "chat",
            when: null,
            payload: { ref, raises: "question" },
          },
          session.token,
        ),
      );
      expect(response.status).toBe(200);
      return (await response.text().then(JSON.parse)).result;
    };
    expect(await relay(other, null)).toMatchObject({
      seq: null,
      state: null,
      problems: [expect.stringContaining("task must match")],
    });
    expect(await relay(ref, task)).toMatchObject({
      seq: null,
      state: null,
      problems: [expect.stringContaining("task must match")],
    });
    expect(await relay(other, task)).toMatchObject({
      seq: null,
      state: null,
      problems: [expect.stringContaining("task must match")],
    });
    expect(await w.projects.storeFor("work", agent()).held()).toEqual([]);
    expect(await relay(ref, null)).toMatchObject({ state: "flagged", problems: [] });
  } finally {
    await w.database.close();
  }
});

test("a_project_may_hold_a_message_and_her_approval_writes_it_as_hers", async () => {
  const w = await signed();
  try {
    const ref = await record(w);
    await new SqliteSettings(w.database, w.clock).setActs(
      "work",
      person("ada"),
      {},
      { message: "hold" },
      null,
    );
    // Use the registered workflow settings on the ordinary API path.
    const { handler } = await import("#api");
    const { SqliteClaims, SqlitePositions, SqliteWorkflows } = await import("#store");
    w.fetch = handler({
      ...w.options,
      workflow: {
        settings: new SqliteSettings(w.database, w.clock),
        claims: new SqliteClaims(w.database, w.clock),
        positions: new SqlitePositions(w.database, w.clock),
        workflows: new SqliteWorkflows(w.database, w.clock),
      },
    });
    const result = await call(w, "ask", {
      ref,
      raises: "question",
      by: "ada",
      text: "Yes.",
      where: "chat",
    });
    expect(result.outcome).toBe("held for approval");
    expect((await call(w, "threads", {})).items).toEqual([]);
    // signed.call closes over its original fetch, whose default message handler still settles the stored act.
    expect((await w.call("approve", { project: "work", seq: result.held })).status).toBe(200);
    const thread = (await call(w, "threads", {})).items[0];
    expect(thread.messages).toHaveLength(1);
    expect(thread.messages[0]).toMatchObject({ by: "ada", text: "Yes.", where: "chat" });
  } finally {
    await w.database.close();
  }
});

test("old_held_adds_and_messages_replay_and_settle_after_q1", async () => {
  const w = await signed();
  try {
    const pending = await storedAdd(w, [["d.md", draft()]]);
    await rebuild(w.database);
    expect((await w.call("approve", { project: "work", seq: pending.held })).status).toBe(200);
    const ref = (await call(w, "search", {})).items[0].id;
    const store = w.projects.storeFor("work", agent());
    const seq = await store.hold({
      kind: "message",
      person: "ada",
      by: "agent",
      operation: "ask",
      ref,
      raises: Raises.QUESTION,
      text: "Old words.",
      where: "chat",
      when: "2026-10-29 09:00",
    });
    await rebuild(w.database);
    expect((await store.held())[0]).toMatchObject({ kind: "message", state: "open" });
    expect((await w.call("approve", { project: "work", seq })).status).toBe(200);
    expect((await call(w, "threads", {})).items[0].messages[0]).toMatchObject({
      by: "ada",
      text: "Old words.",
    });
    await rebuild(w.database);
    expect(await store.held()).toEqual([]);
  } finally {
    await w.database.close();
  }
});

test("an_agents_message_for_a_project_member_is_flagged_with_the_original_quote", async () => {
  const w = await signed();
  try {
    await w.projects.addMember("work", "bo", Role.MEMBER, person("ada"));
    const ref = await record(w);
    const result = await call(w, "ask", {
      ref,
      raises: "question",
      by: "bo",
      text: "Yes.",
      where: "chat",
      when: "yesterday",
    });
    expect((await w.projects.storeFor("work", agent()).held())[0]).toMatchObject({
      person: "bo",
      words: "Yes.",
      when: "yesterday",
      state: "flagged",
    });
    expect((await call(w, "thread", { ref: result.ids[0] })).thread.messages[0]).toMatchObject({
      by: "agent",
      for: "bo",
      text: "Yes.",
    });
  } finally {
    await w.database.close();
  }
});
