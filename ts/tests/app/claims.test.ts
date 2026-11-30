import { expect, test } from "bun:test";
import { ArtefactKind, changedRun, checkTask, type GitFacts, ProjectArtefacts } from "#app";
import { CountingIds } from "./fakes.ts";
import { AUTHOR, movesWorld } from "./moves-world.ts";

const SHA = "a".repeat(40);
const TIP = "b".repeat(40);
const PLACE = { role: "builder", step: "build", entry: 1, tip: TIP };
async function world(repository: string | null = "/synthetic/repository") {
  const w = await movesWorld();
  const stored = await w.workflows.current("storage", "task");
  if (!stored) throw new Error("missing workflow");
  await w.workflows.set(
    "storage",
    AUTHOR,
    "checks",
    {
      ...stored.workflow,
      steps: stored.workflow.steps.map((s) => ({
        ...s,
        checklist: [{ item: "Committed", check: "commit" as const }],
      })),
    },
    {},
    null,
  );
  const settings = await w.settings.of("storage");
  await w.settings.set("storage", AUTHOR, { ...settings, repository }, null, null);
  const calls: unknown[][] = [];
  const facts: GitFacts = {
    async tip() {
      return TIP;
    },
    async commitOn(...args) {
      calls.push(args);
      return args[1] === args[4]
        ? { outcome: "unknown", reason: "commit predates the run" }
        : { outcome: "confirmed", reason: "commit is on the task branch" };
    },
    async pushed(...args) {
      calls.push(args);
      return { outcome: "confirmed", reason: "remote holds commit" };
    },
    async merged(...args) {
      calls.push(args);
      return { outcome: "confirmed", reason: "branch merged" };
    },
  };
  const run = {
    ...changedRun(
      undefined,
      {
        change: "started",
        id: "r-build0",
        task: "k-child0",
        agent: "builder",
        token: "t-build0",
        place: PLACE,
      },
      "2026-11-28T09:30:00+01:00",
      "author",
    ),
    steps: [{ text: "Committed", state: "done", commit: SHA }],
  };
  const deps = {
    ...w.deps,
    facts,
    runs: {
      ...w.runs,
      runs: async () => [run],
      history: w.runs.history.bind(w.runs),
      start: w.runs.start.bind(w.runs),
      change: w.runs.change.bind(w.runs),
    },
  };
  const report = run.steps[0];
  if (!report) throw new Error("missing report");
  return { ...w, deps, calls, run, report };
}
test("committed_is_unknown_when_no_repository_is_set", async () => {
  const w = await world(null);
  const result = await checkTask(w.deps, "storage", "k-child0");
  expect(result.checks[0]).toMatchObject({
    outcome: "unknown",
    reason: "no repository is set",
    step: "build",
    entry: 1,
  });
  expect(w.calls).toEqual([]);
  expect(await w.claims.of("storage", "k-child0")).toEqual(result.checks);
});
test("a_commit_on_the_task_branch_is_confirmed", async () => {
  const w = await world();
  const result = await checkTask(w.deps, "storage", "k-child0");
  expect(result.checks[0]?.outcome).toBe("confirmed");
  expect(w.calls).toEqual([["/synthetic/repository", SHA, "lodge/k-parent", "main", TIP]]);
  expect(result.checks[0]?.settings).toBe((await w.settings.of("storage")).seq);
});
test("a_siblings_earlier_commit_does_not_confirm_committed", async () => {
  const w = await world();
  w.report.commit = TIP;
  const result = await checkTask(w.deps, "storage", "k-child0");
  expect(result.checks[0]).toMatchObject({ outcome: "unknown", reason: "commit predates the run" });
  expect(w.calls[0]?.[4]).toBe(TIP);
});

test("every_check_kind_is_recorded_but_plain_items_remain_reported", async () => {
  const w = await world();
  const stored = await w.workflows.current("storage", "task");
  if (!stored) throw new Error("missing workflow");
  await w.workflows.set(
    "storage",
    AUTHOR,
    "all checks",
    {
      ...stored.workflow,
      steps: stored.workflow.steps.map((s) => ({
        ...s,
        checklist: [
          { item: "Plain", check: null },
          ...(["commit", "pushed", "merged", "gate"] as const).map((check) => ({
            item: "Committed",
            check,
          })),
        ],
      })),
    },
    {},
    null,
  );
  const head = await w.database.db.selectFrom("heads").selectAll().execute();
  const result = await checkTask(w.deps, "storage", "k-child0");
  expect(result.checks.map((c) => [c.kind, c.outcome])).toEqual([
    ["commit", "confirmed"],
    ["pushed", "confirmed"],
    ["merged", "confirmed"],
    ["gate", "unknown"],
  ]);
  expect(w.calls).toContainEqual(["/synthetic/repository", "origin", "lodge/k-parent", SHA]);
  expect(w.calls).toContainEqual(["/synthetic/repository", "lodge/k-parent", "main"]);
  expect(result.checks[3]?.reason).toContain("runner");
  expect(await w.database.db.selectFrom("heads").selectAll().execute()).toEqual(head);
  expect(w.run.steps).toEqual([{ text: "Committed", state: "done", commit: SHA }]);
});
test.each(["task", "step", "entry", "item", "plain"])(
  "a_report_from_another_%s_does_not_confirm_a_commit",
  async (mismatch) => {
    const w = await world();
    if (mismatch === "task") w.run.task = "k-sibling";
    if (mismatch === "step") w.run.place = { ...PLACE, step: "review" };
    if (mismatch === "entry") w.run.place = { ...PLACE, entry: 2 };
    if (mismatch === "item") w.report.text = "Other";
    if (mismatch === "plain") w.run.place = null;
    expect((await checkTask(w.deps, "storage", "k-child0")).checks[0]?.outcome).toBe("unknown");
    expect(w.calls).toEqual([]);
  },
);
test("a_run_without_a_start_tip_uses_the_base_and_a_renamed_task_branch", async () => {
  const w = await world();
  w.run.place = { ...PLACE, tip: null };
  await w.tasks.change("storage", AUTHOR, { change: "branch", id: "k-parent", branch: "topic" });
  expect((await checkTask(w.deps, "storage", "k-child0")).checks[0]?.outcome).toBe("confirmed");
  expect(w.calls[0]).toEqual(["/synthetic/repository", SHA, "topic", "main", null]);
});
test("merged_uses_the_reported_target_and_gate_never_calls_git", async () => {
  const w = await world();
  const stored = await w.workflows.current("storage", "task");
  if (!stored) throw new Error("missing workflow");
  await w.workflows.set(
    "storage",
    AUTHOR,
    "merged",
    {
      ...stored.workflow,
      steps: stored.workflow.steps.map((s) => ({
        ...s,
        checklist: [{ item: "Committed", check: "merged" }],
      })),
    },
    {},
    null,
  );
  Object.assign(w.report, { into: "release" });
  expect((await checkTask(w.deps, "storage", "k-child0")).checks[0]?.outcome).toBe("confirmed");
  expect(w.calls).toEqual([["/synthetic/repository", "lodge/k-parent", "release"]]);
});
test("a_check_settles_after_recording_and_moves_the_done_childs_parent", async () => {
  const w = await world();
  const stored = await w.workflows.current("storage", "task");
  if (!stored) throw new Error("missing workflow");
  await w.workflows.set(
    "storage",
    AUTHOR,
    "settles",
    {
      ...stored.workflow,
      steps: stored.workflow.steps.map((s) => ({
        ...s,
        movesOn: { kind: "findings", above: "minor" },
        requires: "checked",
        onPass: "done",
      })),
    },
    {},
    null,
  );
  await new ProjectArtefacts(w.artefacts, w.tasks, new CountingIds(), "storage", AUTHOR).add({
    task: "k-child0",
    name: "review.md",
    kind: ArtefactKind.REVIEW,
    mediaType: null,
    bytes: new TextEncoder().encode("No findings."),
  });
  const result = await checkTask(w.deps, "storage", "k-child0");
  expect(result.settled).toBe("moved");
  expect((await w.positions.of("storage", "k-child0"))?.step).toBe("done");
  expect((await w.positions.of("storage", "k-parent"))?.step).toBe("sign");
  expect((await w.positions.moves("storage", "k-child0")).at(-1)).toMatchObject({
    by: "server",
    claims: [result.checks[0]?.seq],
    basis: "checked",
  });
});
