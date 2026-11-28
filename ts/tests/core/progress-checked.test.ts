import { expect, test } from "bun:test";
import { effectiveBasis, goMove, type Step, type StepMove, settle, type Workflow } from "#core";
import { at, child, confirmed, facts, PLAN, review, TASK } from "./workflow-literals.ts";

const reviewAt = at("t-1", "review");

function withStep(workflow: Workflow, name: string, more: Partial<Step>): Workflow {
  return {
    ...workflow,
    steps: workflow.steps.map((s) => (s.name === name ? { ...s, ...more } : s)),
  };
}
const planReview = at("p-1", "plan-review", 1, "plan");
const planBuild = at("p-1", "build", 1, "plan");
const MERGED = {
  requires: "checked" as const,
  checklist: [{ item: "merged", check: "merged" as const }],
};
const checkedReview = withStep(TASK, "review", MERGED);
const checkedBuild = withStep(PLAN, "build", MERGED);
const checkedTask = withStep(TASK, "build", { requires: "checked" });
const taskBuild = at("t-1", "build");
const MOVE: StepMove = {
  task: "t-1",
  from: "review",
  to: "done",
  entry: 1,
  basis: "checked",
  by: "lodge",
  reason: null,
  skipped: [],
  relayed: null,
  claims: [7],
  rests: [],
  reverses: null,
  at: "2026-11-28T12:00:00+00:00",
};

test("two_versions_from_one_run_are_one_review", () => {
  const again = { ...review(2, planReview, []), uploader: review(1, planReview, []).uploader };
  const one = facts(PLAN, planReview, {
    reviews: [review(1, planReview, []), again],
    gives: new Set(["review"]),
  });
  expect(settle(PLAN, one)).toMatchObject({ kind: "stay" });
  const ada = { ...review(1, planReview, []), uploader: { person: "ada" } };
  const adaAgain = { ...ada, version: 2 };
  expect(settle(PLAN, { ...one, reviews: [ada, adaAgain] })).toMatchObject({ kind: "stay" });
  expect(settle(PLAN, { ...one, reviews: [ada, review(2, planReview, [])] })).toMatchObject({
    kind: "move",
    to: "build",
  });
});
test("a_checked_findings_step_moves_with_basis_checked_and_its_claims", () => {
  const clean = facts(checkedReview, reviewAt, {
    reviews: [review(1, reviewAt, [])],
    gives: new Set(["review"]),
  });
  expect(settle(checkedReview, clean).kind).toBe("stay");
  const checks = [confirmed(reviewAt, "merged", "merged", 7)];
  expect(settle(checkedReview, { ...clean, checks })).toEqual({
    kind: "move",
    to: "done",
    basis: "checked",
    skipped: [],
    rests: [],
    claims: [7],
  });
});
test("a_checked_children_move_takes_checked_unless_a_child_is_weaker", () => {
  const checks = [confirmed(planBuild, "merged", "merged", 9)];
  const strong = facts(checkedBuild, planBuild, { children: [child("done", 4, "go")], checks });
  expect(settle(checkedBuild, strong)).toEqual({
    kind: "move",
    to: "review",
    basis: "checked",
    skipped: [],
    rests: [4],
    claims: [9],
  });
  const weak = { ...strong, children: [child("done", 4, "reported")] };
  expect(settle(checkedBuild, weak)).toMatchObject({ basis: "reported", claims: [9] });
  expect(settle(checkedBuild, { ...strong, checks: [] }).kind).toBe("stay");
});
test("a_move_resting_on_a_withdrawn_or_missing_check_reads_reported", () => {
  const check = confirmed(reviewAt, "merged", "merged", 7);
  expect(effectiveBasis(MOVE, null, [check])).toBe("checked");
  expect(effectiveBasis(MOVE, null, [{ ...check, withdrawn: true }])).toBe("reported");
  expect(effectiveBasis(MOVE, null, [{ ...check, seq: 8 }])).toBe("reported");
  expect(effectiveBasis({ ...MOVE, basis: "go" }, null, [{ ...check, withdrawn: true }])).toBe(
    "reported",
  );
});
test("an_unconfirmed_checked_item_moves_only_on_the_owners_own_go", () => {
  const reported = facts(checkedTask, taskBuild, { gives: new Set(["report"]) });
  const unknown = {
    ...reported,
    checks: [
      confirmed(taskBuild, "committed", "commit", 1),
      { ...confirmed(taskBuild, "pushed", "pushed", 2), outcome: "unknown" as const },
    ],
  };
  for (const from of ["agent", "relayed"] as const) {
    const refused = goMove(checkedTask, unknown, from);
    expect(refused.kind).toBe("stay");
    if (refused.kind === "stay") expect(refused.why.join(" ")).toContain("owner");
  }
  expect(goMove(checkedTask, unknown, "owner")).toEqual({
    kind: "move",
    to: "review",
    basis: "go",
    skipped: [],
    rests: [],
    claims: [],
  });
  expect(goMove(checkedTask, { ...unknown, gives: new Set() }, "owner").kind).toBe("stay");
});
test("a_children_move_waits_for_the_steps_outputs", () => {
  const giving = withStep(PLAN, "build", { gives: ["report"] });
  const done = facts(giving, planBuild, { children: [child("done", 4, "go")] });
  expect(settle(giving, done).kind).toBe("stay");
  expect(settle(giving, { ...done, gives: new Set(["report"]) })).toMatchObject({ kind: "move" });
});
test("settle_and_go_read_the_step_the_workflow_names_at_the_tasks_position", () => {
  const passing = facts(TASK, reviewAt, {
    reviews: [review(1, reviewAt, [])],
    gives: new Set(["review"]),
  });
  expect(settle(TASK, passing)).toMatchObject({ kind: "move", to: "done" });
  for (const position of [at("t-1", "done"), at("t-1", "nowhere"), taskBuild]) {
    const moved = { ...passing, position };
    expect(settle(TASK, moved).kind).toBe("stay");
    expect(goMove(TASK, moved, "owner").kind).toBe("stay");
  }
});
