import { expect, test } from "bun:test";
import { agent, type Runs, workflowStartGate } from "#app";
import { created, moveOf } from "../store/workflow-support.ts";
import { AUTHOR, movesWorld } from "./moves-world.ts";

async function startsWorld() {
  const w = await movesWorld();
  const stored = await w.workflows.current("storage", "task");
  if (!stored) throw new Error("missing flow");
  await w.workflows.set(
    "storage",
    AUTHOR,
    "next",
    {
      ...stored.workflow,
      start: { mayStartRoles: { builder: ["reviewer"] }, maxDepth: 1, maxLive: 2 },
      steps: stored.workflow.steps.map((s) =>
        s.name === "build" ? { ...s, movesOn: { kind: "next" }, gives: ["report"] } : s,
      ),
    },
    {},
    null,
  );
  const task = (await w.tasks.tasks("storage")).find((t) => t.id === "k-child0");
  if (!task) throw new Error("missing child");
  const start = { project: "storage", actor: AUTHOR, task, step: "review", depth: 0, live: 0 };
  return { ...w, start };
}
test("next_waits_for_outputs_at_this_entry_then_moves_as_lodge", async () => {
  const w = await startsWorld();
  expect((await workflowStartGate(w.deps).beforeStart(w.start)).join(" ")).toContain("report");
  await w.artefacts.upload("storage", AUTHOR, {
    id: "a-report",
    task: "k-child0",
    name: "report.txt",
    kind: "report",
    mediaType: "text/plain",
    bytes: new Uint8Array(),
    review: null,
  });
  const gate = workflowStartGate(w.deps);
  expect(await gate.beforeStart(w.start)).toEqual([]);
  await gate.started(w.start, "r-next00");
  expect((await w.positions.moves("storage", "k-child0")).at(-1)).toMatchObject({
    from: "build",
    to: "review",
    by: "server",
    basis: "reported",
  });
});
test("a_child_waits_for_its_earlier_sibling_to_finish", async () => {
  const w = await startsWorld();
  const second = await w.create(created("k-secnd0", "task", "k-parent"));
  const gate = workflowStartGate(w.deps);
  expect((await gate.beforeStart({ ...w.start, task: second, step: "build" })).join(" ")).toContain(
    "earlier sibling",
  );
  await w.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-child0", "build", "done"),
    { change: "done", id: "k-child0" },
    null,
  );
  expect(await gate.beforeStart({ ...w.start, task: second, step: "build" })).toEqual([]);
});
test("the_start_rules_use_the_runs_role_and_apply_chain_bounds", async () => {
  const w = await startsWorld();
  const real = w.runs;
  const runs: Runs = {
    start: real.start.bind(real),
    change: real.change.bind(real),
    history: real.history.bind(real),
    runs: async () => [
      {
        id: "r-own000",
        task: "k-child0",
        place: { role: "builder", step: "build", entry: 1, tip: null },
      } as Awaited<ReturnType<Runs["runs"]>>[number],
    ],
  };
  const gate = workflowStartGate({ ...w.deps, runs });
  const start = { ...w.start, actor: agent("reviewer", { id: "r-own000", task: "k-child0" }) };
  expect((await gate.beforeStart(start)).join(" ")).not.toContain("do not let");
  expect((await gate.beforeStart({ ...start, depth: 2 })).join(" ")).toContain("deeper");
  expect((await gate.beforeStart({ ...start, live: 2 })).join(" ")).toContain("live runs");
  expect((await gate.beforeStart({ ...start, step: "build" })).join(" ")).toContain(
    "do not let a builder start a builder",
  );
  expect((await gate.beforeStart({ ...start, actor: agent("builder") })).join(" ")).toContain(
    "project token",
  );
  expect(
    (
      await gate.beforeStart({
        ...start,
        actor: agent("builder", { id: "r-plain0", task: "k-child0" }),
      })
    ).join(" "),
  ).toContain("no role");
});
