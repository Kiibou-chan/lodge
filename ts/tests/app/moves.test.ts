import { expect, test } from "bun:test";
import { back, go, moveHandler, settleAfterMove, workflowStartGate } from "#app";
import { rebuild } from "#store";
import { moveOf } from "../store/workflow-support.ts";
import { AUTHOR, BUILDER, movesWorld } from "./moves-world.ts";

test("a_child_reaching_done_settles_its_parent", async () => {
  const w = await movesWorld();
  await w.positions.move("storage", AUTHOR, moveOf("k-child0", "build", "sign"), null, null);
  await go(w.deps, "storage", AUTHOR, "k-child0");
  expect((await w.positions.of("storage", "k-parent"))?.step).toBe("sign");
  const child = (await w.positions.moves("storage", "k-child0")).at(-1);
  expect((await w.positions.moves("storage", "k-parent")).at(-1)).toMatchObject({
    by: "server",
    rests: [child?.seq],
    basis: "go",
  });
  expect((await w.tasks.tasks("storage")).find((t) => t.id === "k-child0")?.state).toBe("done");
});
test("an_agent_go_without_by_is_refused", async () => {
  const w = await movesWorld();
  await expect(go(w.deps, "storage", BUILDER, "k-child0")).rejects.toThrow("relay");
  expect((await w.positions.of("storage", "k-child0"))?.step).toBe("build");
});
test("a_childs_start_is_refused_while_its_parent_is_not_at_its_children_done_step", async () => {
  const w = await movesWorld();
  await w.positions.move("storage", AUTHOR, moveOf("k-parent", "children", "sign"), null, null);
  const task = (await w.tasks.tasks("storage")).find((t) => t.id === "k-child0");
  if (!task) throw new Error("missing child");
  expect(
    (
      await workflowStartGate(w.deps).beforeStart({
        project: "storage",
        actor: AUTHOR,
        task,
        step: "build",
        depth: 0,
        live: 0,
      })
    ).join(" "),
  ).toContain("children");
});
test("a_go_after_the_next_run_started_is_no_longer_reversible", async () => {
  const w = await movesWorld();
  const handler = moveHandler(w.deps, "go");
  const effect = await handler.apply("storage", BUILDER, { task: "k-child0" }, await w.relay(), {
    person: "author",
  });
  if (effect === "already") throw new Error("not applied");
  expect(await handler.reversible("storage", effect)).toBeNull();
  await w.runs.start(
    "storage",
    AUTHOR,
    { change: "started", id: "r-next00", task: "k-child0", agent: "builder", token: "tok-next" },
    {
      token: {
        id: "tok-next",
        project: "storage",
        label: "run",
        role: null,
        issued: "now",
        revoked: null,
        mintedBy: null,
        session: { id: "r-next00", task: "k-child0" },
      },
      hash: "hash",
    },
  );
  expect(await handler.reversible("storage", effect)).toContain("send it back instead");
});
test("reversing_a_childs_go_after_its_parent_settled_is_refused", async () => {
  const w = await movesWorld();
  await w.positions.move("storage", AUTHOR, moveOf("k-child0", "build", "sign"), null, null);
  const handler = moveHandler(w.deps, "go");
  const applied = await w.relay();
  const effect = await handler.apply("storage", BUILDER, { task: "k-child0" }, applied, {
    person: "author",
  });
  if (effect === "already") throw new Error("not applied");
  await settleAfterMove(w.deps, "storage", "k-child0");
  expect((await w.positions.moves("storage", "k-parent")).at(-1)?.basis).toBe("reported");
  expect(await handler.reversible("storage", effect)).toContain("send it back instead");
  await expect(
    handler.reverse("storage", AUTHOR, effect, "Undo", {
      ...applied,
      event: "act-reversed",
      from: "flagged",
      by: "person",
    }),
  ).rejects.toThrow("send it back instead");
});
test("a_reversed_send_back_restores_the_fix_round_count", async () => {
  const w = await movesWorld();
  await back(w.deps, "storage", AUTHOR, "k-child0", null, "Fix it");
  const before = await w.positions.of("storage", "k-child0");
  const handler = moveHandler(w.deps, "send-back");
  const applied = await w.relay();
  const effect = await handler.apply(
    "storage",
    BUILDER,
    { task: "k-child0", target: "fix", reason: "Try again" },
    applied,
    { person: "author" },
  );
  if (effect === "already") throw new Error("not applied");
  expect((await w.positions.of("storage", "k-child0"))?.entries["fix"]).toBe(2);
  await handler.reverse("storage", AUTHOR, effect, "Undo", {
    ...applied,
    event: "act-reversed",
    from: "flagged",
    by: "person",
  });
  expect(await w.positions.of("storage", "k-child0")).toEqual(before);
});

test("reversing_a_go_retains_the_restored_entry_outputs", async () => {
  const w = await movesWorld();
  const stored = await w.workflows.current("storage", "task");
  if (!stored) throw new Error("missing flow");
  const flow = stored.workflow;
  await w.workflows.set(
    "storage",
    AUTHOR,
    "outputs",
    {
      ...flow,
      steps: flow.steps.map((s) => (s.name === "build" ? { ...s, gives: ["report"] } : s)),
    },
    {},
    null,
  );
  await w.artefacts.upload("storage", AUTHOR, {
    id: "a-report",
    task: "k-child0",
    name: "report.txt",
    kind: "report",
    mediaType: "text/plain",
    bytes: new Uint8Array(),
    review: null,
  });
  const handler = moveHandler(w.deps, "go");
  const check = () => handler.check("storage", BUILDER, { task: "k-child0" }, { person: "author" });
  expect(await check()).toEqual([]);
  const beforePosition = await w.positions.of("storage", "k-child0");
  const applied = await w.relay();
  const effect = await handler.apply("storage", BUILDER, { task: "k-child0" }, applied, {
    person: "author",
  });
  if (effect === "already") throw new Error("not applied");
  await handler.reverse("storage", AUTHOR, effect, "Undo", {
    ...applied,
    event: "act-reversed",
    from: "flagged",
    by: "person",
  });
  expect(await w.positions.of("storage", "k-child0")).toEqual(beforePosition);
  const snapshot = async () => ({
    positions: await w.positions.all("storage"),
    tasks: await w.tasks.tasks("storage"),
    acts: await w.store.actHistory(),
  });
  const before = await snapshot();
  await rebuild(w.database);
  expect(await snapshot()).toEqual(before);
  expect(await check()).toEqual([]);
  await go(w.deps, "storage", AUTHOR, "k-child0");
  await back(w.deps, "storage", AUTHOR, "k-child0", "build", "New entry");
  expect((await check()).join(" ")).toContain("report");
});
