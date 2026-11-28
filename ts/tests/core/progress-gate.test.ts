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
  const both = [confirmed(build, "committed", "commit"), confirmed(build, "pushed", "pushed")];
  expect(nextStartProblems(checkedTask, { ...ready, checks: both }, "review")).toEqual([]);
  const withdrawn = both.map((c) => (c.item === "pushed" ? { ...c, withdrawn: true } : c));
  expect(nextStartProblems(checkedTask, { ...ready, checks: withdrawn }, "review")).toHaveLength(1);
  const thenUnknown = [
    ...both,
    { ...confirmed(build, "pushed", "pushed"), outcome: "unknown" as const },
  ];
  expect(nextStartProblems(checkedTask, { ...ready, checks: thenUnknown }, "review")).toHaveLength(
    1,
  );
  const otherEntry = both.map((c) => ({ ...c, entry: 2 }));
  expect(nextStartProblems(checkedTask, { ...ready, checks: otherEntry }, "review")).toHaveLength(
    2,
  );
});
