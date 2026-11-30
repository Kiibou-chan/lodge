import { expect, test } from "bun:test";
import { nextStartProblems } from "#core";
import { at, confirmed, facts, PLAN, TASK } from "./workflow-literals.ts";

const build = at("t-1", "build");
const checkedTask = {
  ...TASK,
  steps: TASK.steps.map((s) => (s.name === "build" ? { ...s, requires: "checked" as const } : s)),
};

test("the_next_start_waits_for_the_steps_outputs", () => {
  expect(nextStartProblems(TASK, facts(TASK, build), "build")).toEqual([]);
  const problems = nextStartProblems(TASK, facts(TASK, build), "review");
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("report");
  expect(
    nextStartProblems(TASK, facts(TASK, build, { gives: new Set(["report"]) }), "review"),
  ).toEqual([]);
});
test("a_start_for_any_other_step_is_refused", () => {
  const ready = facts(TASK, build, { gives: new Set(["report"]) });
  expect(nextStartProblems(TASK, ready, "fix")[0]).toContain("build");
  expect(nextStartProblems(TASK, ready, "recheck")).toHaveLength(1);
  expect(nextStartProblems(TASK, ready, "nowhere")[0]).toContain("nowhere");
  expect(nextStartProblems(TASK, facts(TASK, at("t-1", "done")), "build")[0]).toContain("done");
});
test("the_then_step_of_a_step_that_moves_by_go_or_findings_cannot_start", () => {
  const mock = facts(PLAN, at("p-1", "mock", 1, "plan"), { gives: new Set(["mock"]) });
  expect(nextStartProblems(PLAN, mock, "plan")[0]).toContain("a go");
  const review = facts(TASK, at("t-1", "review"), { gives: new Set(["review"]) });
  expect(nextStartProblems(TASK, review, "done")).toHaveLength(1);
  const planReview = facts(PLAN, at("p-1", "plan-review", 1, "plan"), {
    gives: new Set(["review"]),
  });
  expect(nextStartProblems(PLAN, planReview, "build")[0]).toContain("findings");
});
test("a_checked_step_waits_for_its_last_checks_to_confirm", () => {
  const ready = facts(checkedTask, build, { gives: new Set(["report"]) });
  expect(nextStartProblems(checkedTask, ready, "review")).toHaveLength(2);
  const both = [
    confirmed(build, "committed", "commit", 1),
    confirmed(build, "pushed", "pushed", 2),
  ];
  expect(nextStartProblems(checkedTask, { ...ready, checks: both }, "review")).toEqual([]);
  const withdrawn = both.map((c) => (c.item === "pushed" ? { ...c, withdrawn: true } : c));
  expect(nextStartProblems(checkedTask, { ...ready, checks: withdrawn }, "review")).toHaveLength(1);
  const thenUnknown = [
    ...both,
    { ...confirmed(build, "pushed", "pushed", 3), outcome: "unknown" as const },
  ];
  expect(nextStartProblems(checkedTask, { ...ready, checks: thenUnknown }, "review")).toHaveLength(
    1,
  );
  const otherEntry = both.map((c) => ({ ...c, entry: 2 }));
  expect(nextStartProblems(checkedTask, { ...ready, checks: otherEntry }, "review")).toHaveLength(
    2,
  );
});
test("the_last_check_is_the_one_with_the_highest_seq_whatever_the_order", () => {
  const ready = facts(checkedTask, build, { gives: new Set(["report"]) });
  const later = [
    { ...confirmed(build, "pushed", "pushed", 5), outcome: "unknown" as const },
    confirmed(build, "committed", "commit", 1),
    confirmed(build, "pushed", "pushed", 2),
  ];
  expect(nextStartProblems(checkedTask, { ...ready, checks: later }, "review")).toHaveLength(1);
  const earlier = [
    confirmed(build, "pushed", "pushed", 6),
    confirmed(build, "committed", "commit", 1),
    { ...confirmed(build, "pushed", "pushed", 2), outcome: "unknown" as const },
  ];
  expect(nextStartProblems(checkedTask, { ...ready, checks: earlier }, "review")).toEqual([]);
});
test("a_check_counts_only_for_its_own_task_step_item_and_kind", () => {
  const ready = facts(checkedTask, build, { gives: new Set(["report"]) });
  const both = [
    confirmed(build, "committed", "commit", 1),
    confirmed(build, "pushed", "pushed", 2),
  ];
  const others = [
    { task: "t-2" },
    { step: "review" },
    { item: "something else" },
    { kind: "merged" as const },
  ];
  for (const other of others) {
    const checks = both.map((c) => ({ ...c, ...other }));
    expect(nextStartProblems(checkedTask, { ...ready, checks }, "review")).toHaveLength(2);
  }
});
test("an_unconfirmed_item_names_who_can_still_move_the_task", () => {
  const ready = facts(checkedTask, build, { gives: new Set(["report"]) });
  const [problem] = nextStartProblems(checkedTask, ready, "review");
  expect(problem).toContain("only the task's owner, with her own go");
});
test("a_refusal_never_names_done_as_a_step_to_start", () => {
  const review = facts(TASK, at("t-1", "review"), { gives: new Set(["review"]) });
  const [problem] = nextStartProblems(TASK, review, "fix");
  expect(problem).not.toContain("done");
  expect(problem).toContain("review");
});
test("the_gate_refuses_facts_whose_step_is_not_the_tasks", () => {
  const review = TASK.steps[1];
  if (!review) throw new Error("no review step");
  const stale = { ...facts(TASK, build, { gives: new Set(["report"]) }), step: review };
  const [problem] = nextStartProblems(TASK, stale, "review");
  expect(problem).toContain("build");
  expect(problem).toContain("review");
  expect(nextStartProblems(TASK, stale, "done")).toHaveLength(1);
});
