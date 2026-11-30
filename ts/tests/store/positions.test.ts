import { expect, test } from "bun:test";
import { agent, Conflict, person } from "#app";
import { events } from "./support.ts";
import {
  adopted,
  created,
  heldAct,
  heldState,
  moveOf,
  stamp,
  workflowOf,
} from "./workflow-support.ts";

const REOPEN = { change: "reopened", where: "chat", when: null, reason: "a gap" } as const;
async function adoptPlans(context: Awaited<ReturnType<typeof adopted>>) {
  const plan = workflowOf("plan", ["plan", "build"]);
  await context.workflows.set("storage", person("author"), "text", plan, {}, null);
}
async function kinds(context: Awaited<ReturnType<typeof adopted>>) {
  return (await events(context.database)).map((event) => event.kind);
}

test("a_move_to_done_and_task_done_are_one_transaction", async () => {
  const context = await adopted();
  await adoptPlans(context);
  await context.create(created("k-plan00", "plan"));
  await context.create(created("k-task00", "task", "k-plan00"));
  const count = (await events(context.database)).length;
  await expect(
    context.positions.move(
      "storage",
      person("author"),
      moveOf("k-plan00", "plan", "done"),
      { change: "done", id: "k-plan00" },
      null,
    ),
  ).rejects.toThrow("open children");
  expect((await events(context.database)).length).toBe(count);
  expect(await context.positions.of("storage", "k-plan00")).toMatchObject({ step: "plan" });
  const at = await context.positions.move(
    "storage",
    person("author"),
    moveOf("k-task00", "build", "done"),
    { change: "done", id: "k-task00" },
    null,
  );
  expect(at).toMatchObject({ step: "done", entry: 1 });
  expect((await kinds(context)).slice(-2)).toEqual(["step-moved", "task-done"]);
  const [, task] = await context.tasks.tasks("storage");
  expect(task?.state).toBe("done");
});
test("a_move_to_or_from_done_carries_its_task_change", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const author = person("author");
  await expect(
    context.positions.move("storage", author, moveOf("k-task00", "build", "done"), null, null),
  ).rejects.toThrow("a move to done marks the task done");
  await context.positions.move(
    "storage",
    author,
    moveOf("k-task00", "build", "done"),
    {
      change: "done",
      id: "k-task00",
    },
    null,
  );
  await expect(
    context.positions.move("storage", author, moveOf("k-task00", "done", "fix"), null, null),
  ).rejects.toThrow("a move from done reopens the task");
  await context.positions.move(
    "storage",
    author,
    moveOf("k-task00", "done", "fix"),
    {
      ...REOPEN,
      id: "k-task00",
    },
    null,
  );
  expect((await context.tasks.tasks("storage"))[0]?.state).toBe("open");
});
test("a_move_from_a_step_the_task_is_not_at_is_a_conflict", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  await expect(
    context.positions.move(
      "storage",
      person("author"),
      moveOf("k-task00", "review", "fix"),
      null,
      null,
    ),
  ).rejects.toThrow(Conflict);
  await expect(
    context.positions.move(
      "storage",
      person("author"),
      moveOf("k-task00", "build", "nowhere"),
      null,
      null,
    ),
  ).rejects.toThrow("no step named nowhere");
});
test("new_kinds_leave_the_head_alone", async () => {
  const context = await adopted();
  const head = async () =>
    (await context.database.db.selectFrom("heads").select("rev").executeTakeFirstOrThrow()).rev;
  const before = await head();
  await context.create(created("k-task00"));
  await context.positions.move(
    "storage",
    person("author"),
    moveOf("k-task00", "build", "review"),
    null,
    null,
  );
  await context.claims.record("storage", person("author"), {
    task: "k-task00",
    step: "build",
    entry: 1,
    item: "committed",
    kind: "commit",
    outcome: "confirmed",
    reason: "on the branch",
    settings: 0,
    withdrawn: false,
    at: "",
  });
  await context.settings.set(
    "storage",
    person("author"),
    {
      repository: "/srv/a",
      remote: "origin",
      base: "main",
      silentAfter: 30,
    },
    null,
    null,
  );
  await context.settings.setActs("storage", person("author"), {}, { go: "hold" }, null);
  expect(new Set(await kinds(context))).toEqual(
    new Set([
      "project",
      "member",
      "workflow-set",
      "task-created",
      "step-placed",
      "step-moved",
      "claim-checked",
      "process-set",
      "act-rules-set",
    ]),
  );
  expect(await head()).toBe(before);
});
test("a_relayed_move_and_its_act_applied_are_one_transaction", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const seq = await heldAct(context);
  const relayed = { ...moveOf("k-task00", "build", "review"), relayed: seq, basis: "go" as const };
  const applied = stamp(seq, "act-applied", "open");
  const builder = agent("builder");
  await expect(
    context.positions.move("storage", builder, { ...relayed, from: "fix" }, null, applied),
  ).rejects.toThrow(Conflict);
  expect(await heldState(context, seq)).toBe("open");
  expect(await context.positions.move("storage", builder, relayed, null, applied)).toMatchObject({
    step: "review",
  });
  expect((await kinds(context)).slice(-2)).toEqual(["act-applied", "step-moved"]);
  expect(await heldState(context, seq)).toBe("flagged");
  const count = (await events(context.database)).length;
  expect(await context.positions.move("storage", builder, relayed, null, applied)).toBe("already");
  expect((await events(context.database)).length).toBe(count);
  const [, move] = await context.positions.moves("storage", "k-task00");
  expect(move).toMatchObject({ relayed: seq, by: "agent builder", basis: "go", entry: 1 });
});
test("a_reversal_and_its_act_reversed_are_one_transaction", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const seq = await heldAct(context);
  const relayed = { ...moveOf("k-task00", "build", "done"), relayed: seq };
  await context.positions.move(
    "storage",
    agent("builder"),
    relayed,
    { change: "done", id: "k-task00" },
    stamp(seq, "act-applied", "open"),
  );
  const [, move] = await context.positions.moves("storage", "k-task00");
  const reversed = stamp(seq, "act-reversed", "flagged");
  expect(
    await context.positions.restore(
      "storage",
      person("author"),
      move?.seq ?? 0,
      "too soon",
      reversed,
    ),
  ).toMatchObject({ step: "build", entry: 1 });
  expect((await kinds(context)).slice(-3)).toEqual(["act-reversed", "step-moved", "task-reopened"]);
  expect(await heldState(context, seq)).toBe("reversed");
  const [task] = await context.tasks.tasks("storage");
  expect(task?.state).toBe("open");
  const count = (await events(context.database)).length;
  expect(
    await context.positions.restore("storage", person("author"), move?.seq ?? 0, "again", reversed),
  ).toBe("already");
  expect((await events(context.database)).length).toBe(count);
});
test("a_reversal_restores_the_entry_counts", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const author = person("author");
  for (const [from, to] of [
    ["build", "review"],
    ["review", "fix"],
    ["fix", "review"],
  ] as const)
    await context.positions.move("storage", author, moveOf("k-task00", from, to), null, null);
  const before = await context.positions.of("storage", "k-task00");
  expect(before).toMatchObject({
    step: "review",
    entry: 2,
    entries: { build: 1, review: 2, fix: 1 },
  });
  await context.positions.move(
    "storage",
    author,
    { ...moveOf("k-task00", "review", "fix"), reason: "a gap" },
    null,
    null,
  );
  const last = (await context.positions.moves("storage", "k-task00")).at(-1);
  expect(last).toMatchObject({ to: "fix", entry: 2, reason: "a gap" });
  const restored = await context.positions.restore(
    "storage",
    author,
    last?.seq ?? 0,
    "wrong",
    null,
  );
  const { since: _since, ...kept } = before ?? {};
  expect(restored).toMatchObject(kept);
  expect((await context.positions.moves("storage", "k-task00")).at(-1)).toMatchObject({
    from: "fix",
    to: "review",
    entry: 2,
    reverses: last?.seq,
    reason: "wrong",
  });
  await expect(
    context.positions.restore("storage", author, last?.seq ?? 0, "twice", null),
  ).rejects.toThrow(Conflict);
});
test("a_task_created_on_an_unadopted_kind_is_not_placed_and_a_placed_plan_gets_its_branch", async () => {
  const context = await adopted();
  await context.create(created("k-plan00", "plan"));
  expect(await context.positions.of("storage", "k-plan00")).toBeNull();
  expect((await context.tasks.tasks("storage"))[0]?.branch).toBeNull();
  const task = await context.create(created("k-task00"));
  expect(task.branch).toBeNull();
  expect(await context.positions.of("storage", "k-task00")).toMatchObject({
    task: "k-task00",
    kind: "task",
    step: "build",
    entry: 1,
    entries: { build: 1 },
  });
  const [placed] = await context.positions.moves("storage", "k-task00");
  expect(placed).toMatchObject({ from: null, to: "build", by: "server", skipped: [] });
  await context.workflows.set(
    "storage",
    person("author"),
    "text",
    workflowOf("plan", ["plan"]),
    {},
    null,
  );
  await context.create(created("k-plan01", "plan"));
  const plan = (await context.tasks.tasks("storage")).find((t) => t.id === "k-plan01");
  expect(plan?.branch).toBe("lodge/k-plan01");
  const last = (await events(context.database)).at(-1);
  expect([last?.kind, last?.actor]).toEqual(["task-branch", "server"]);
});
