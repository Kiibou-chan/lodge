import { expect, test } from "bun:test";
import { issueToken } from "#api";
import { agent, relaying } from "#app";
import { runThread } from "#cli";
import { threadPath } from "#core";
import { rebuild } from "#store";
import { MemoryPlacements } from "../app/placement-fakes.ts";
import { FakeHub, machine } from "../app/relay-fakes.ts";
import { draft } from "./person-fixtures.ts";
import { signed } from "./signed.ts";

type World = Awaited<ReturnType<typeof signed>>;
async function call(w: World, op: string, body: Record<string, unknown>, token?: string) {
  const r = await w.fetch(w.request(op, { project: "work", ...body }, token));
  expect(r.status).toBe(200);
  return (await r.text().then(JSON.parse)).result;
}

test("the_attribution_actually_written_passes_the_existing_role_validator", async () => {
  const w = await signed();
  try {
    const task = (await call(w, "task-new", { title: "Task" })).id;
    const token = await issueToken(w.options, "work", "invalid-attribution", "author-helper");
    const response = await w.fetch(
      w.request(
        "ask",
        {
          project: "work",
          ref: task,
          raises: "question",
          by: "ada",
          text: "Keep it?",
          where: "chat",
        },
        token.secret,
      ),
    );
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(
      "name a person of the project exactly, or use your own role",
    );
    expect(await w.projects.storeFor("work", agent()).held()).toEqual([]);
    expect((await call(w, "threads", {})).items).toEqual([]);
  } finally {
    await w.database.close();
  }
});

test.each([
  ["record", "ada"],
  ["record", "server"],
  ["work", "ada"],
  ["work", "server"],
])("colliding_role_%s_%s_remains_an_agent", async (kind, role) => {
  const w = await signed();
  try {
    const ref =
      kind === "record"
        ? (await call(w, "add", { drafts: [["d.md", draft("reviewer")]] })).ids[0]
        : (await call(w, "task-new", { title: "Task" })).id;
    const store = w.projects.storeFor("work", agent());
    const token = await issueToken(w.options, "work", "collision", role);
    const asked = await call(
      w,
      "ask",
      {
        ref,
        raises: "question",
        by: "ada",
        text: "Keep it?",
        where: "chat",
      },
      token.secret,
    );
    await call(
      w,
      "reply",
      {
        thread: asked.ids[0],
        by: "ada",
        text: `Written by role ${role}.`,
        where: "chat",
      },
      token.secret,
    );
    const shown = await call(w, "thread", { ref: asked.ids[0] });
    expect(shown.thread.messages).toHaveLength(2);
    for (const m of shown.thread.messages)
      expect(m).toMatchObject({ by: `agent ${role}`, for: "ada", where: "chat" });
    const raw =
      kind === "record"
        ? (await store.trees())[0].files.get(threadPath(shown.thread.id))
        : (await store.workThreads()).find((t) => t.id === shown.thread.id)?.text;
    expect(raw).toContain(`by: "agent ${role}"`);
    expect(raw).toContain('for: "ada"');
    expect((await store.held()).filter((h) => h.state === "flagged")).toHaveLength(2);
    await rebuild(w.database);
    expect((await call(w, "thread", { ref: asked.ids[0] })).thread).toEqual(shown.thread);
  } finally {
    await w.database.close();
  }
});

test("project_token_collision_messages_never_enter_the_person_runner_channel", async () => {
  const w = await signed();
  try {
    const task = (await call(w, "task-new", { title: "Task" })).id;
    const run = await call(w, "session-start", { task, agent: "claude-code" });
    const thread = (
      await call(
        w,
        "session-ask",
        {
          by: "builder",
          text: "Ready?",
          options: [],
        },
        run.token,
      )
    ).ids[0];
    const hub = new FakeHub([machine("m-laptop", "ada")]);
    const placements = new MemoryPlacements();
    await placements.place("work", {
      session: run.session.id,
      task,
      machine: "m-laptop",
      kind: "claude-code",
      mode: "default",
      cloud: null,
      thread,
      relayed: 0,
      starter: "person",
      parent: null,
      root: task,
      depth: 0,
    });
    const relay = relaying({
      hub,
      placements,
      store: (p) => w.projects.storeFor(p, agent()),
      personOf: async () => "ada",
      log: (line) => w.logs.push(line),
    });
    for (const role of ["ada", "server"]) {
      const token = await issueToken(w.options, "work", "collision", role);
      await call(
        w,
        "reply",
        {
          thread,
          by: "ada",
          text: `Written by role ${role}.`,
          where: "chat",
        },
        token.secret,
      );
    }
    await relay.afterPublish("work", thread);
    expect(hub.says).toEqual([]);
    expect((await w.projects.storeFor("work", agent()).held()).map((h) => h.state)).toEqual([
      "flagged",
      "flagged",
    ]);
    expect(
      (
        await w.call("reply", {
          project: "work",
          thread,
          by: "ada",
          text: "My own words.",
          where: "page",
        })
      ).status,
    ).toBe(200);
    await relay.afterPublish("work", thread);
    expect(hub.says.map((s) => s.text)).toEqual(["My own words."]);
  } finally {
    await w.database.close();
  }
});

for (const kind of ["record", "work"]) {
  test.each(["approve", "decline"])(
    `closed_${kind}_settlement_%s_never_claims_she_closed_it`,
    async (op) => {
      const w = await signed();
      try {
        const ref =
          kind === "record"
            ? (await call(w, "add", { drafts: [["d.md", draft("reviewer")]] })).ids[0]
            : (await call(w, "task-new", { title: "Task" })).id;
        const asked = await call(w, "ask", {
          ref,
          raises: "question",
          by: "ada",
          text: "Keep it?",
          where: "chat",
        });
        await call(w, "close", {
          thread: asked.ids[0],
          by: "reviewer",
          text: "The reviewer closes this.",
        });
        expect(
          (
            await w.call(op, {
              project: "work",
              seq: asked.held,
              ...(op === "decline" ? { reason: "Changed my mind." } : {}),
            })
          ).status,
        ).toBe(200);
        const shown = await call(w, "thread", { ref: asked.ids[0] });
        let out = "";
        expect(
          await runThread(
            { kind: "thread", ref: asked.ids[0] },
            async () => shown,
            (s) => {
              out += s;
            },
          ),
        ).toBe(0);
        expect(shown.thread.state).toBe("closed");
        expect(out).toContain(" · closed · ");
        expect(out).toContain("The reviewer closes this.");
        expect(out).toContain(
          op === "approve" ? "I confirm message 1" : "is withdrawn: Changed my mind.",
        );
        expect(out).not.toContain("closed by ada");
        expect(out).not.toContain("closed by ");
      } finally {
        await w.database.close();
      }
    },
  );
}
