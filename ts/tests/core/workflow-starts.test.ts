import { expect, test } from "bun:test";
import { MAX_DEPTH, MAX_LIVE_PER_ROOT, type StartRules, startRuleProblems } from "#core";

const rules: StartRules = {
  mayStartRoles: {
    coordinator: ["task-coordinator", "planner", "reviewer", "builder", "rechecker"],
    "task-coordinator": ["planner", "reviewer", "builder", "rechecker"],
  },
  maxDepth: 2,
  maxLive: 4,
};
const person = { person: true, role: null };
const coordinator = { person: false, role: "coordinator" };

test("a_person_starts_any_role", () => {
  expect(startRuleProblems(rules, person, "coordinator", 0, 0)).toEqual([]);
  expect(startRuleProblems(rules, person, "anything-at-all", 0, 0)).toEqual([]);
});
test("an_agent_role_starts_only_the_roles_listed_under_it", () => {
  expect(startRuleProblems(rules, coordinator, "builder", 1, 1)).toEqual([]);
  expect(startRuleProblems(rules, coordinator, "coordinator", 1, 1)).toHaveLength(1);
  const taskCoordinator = { person: false, role: "task-coordinator" };
  expect(startRuleProblems(rules, taskCoordinator, "task-coordinator", 2, 1)[0]).toContain(
    "task-coordinator",
  );
  expect(
    startRuleProblems(rules, { person: false, role: "builder" }, "reviewer", 1, 1),
  ).toHaveLength(1);
});
test("a_plain_session_starts_no_step_run", () => {
  const problems = startRuleProblems(rules, { person: false, role: null }, "builder", 1, 1);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("plain session");
});
test("a_role_named_like_an_object_key_lists_nothing", () => {
  for (const role of ["constructor", "toString", "__proto__", "hasOwnProperty"])
    expect(startRuleProblems(rules, { person: false, role }, "builder", 1, 0)).toHaveLength(1);
});
test("depth_and_live_bound_the_start", () => {
  expect(startRuleProblems(rules, coordinator, "builder", 3, 0)[0]).toContain("depth");
  expect(startRuleProblems(rules, coordinator, "builder", 2, 3)).toEqual([]);
  expect(startRuleProblems(rules, coordinator, "builder", 2, 4)[0]).toContain("4");
  const shallow = { ...rules, maxDepth: 0, maxLive: 1 };
  expect(startRuleProblems(shallow, coordinator, "builder", 1, 0)).toHaveLength(1);
  expect(startRuleProblems(shallow, person, "builder", 0, 1)).toHaveLength(1);
  expect(startRuleProblems(shallow, person, "builder", 0, 0)).toEqual([]);
});
test("start_rules_never_widen_step_4s_depth", () => {
  const wide = { ...rules, maxDepth: MAX_DEPTH + 3 };
  expect(startRuleProblems(wide, coordinator, "builder", MAX_DEPTH + 1, 0)).toHaveLength(1);
  expect(startRuleProblems(wide, coordinator, "builder", MAX_DEPTH, 0)).toEqual([]);
});
test("start_rules_never_widen_step_4s_live_bound", () => {
  const wide = { ...rules, maxLive: MAX_LIVE_PER_ROOT + 3 };
  expect(startRuleProblems(wide, person, "builder", 0, MAX_LIVE_PER_ROOT)).toHaveLength(1);
  expect(startRuleProblems(wide, person, "builder", 0, MAX_LIVE_PER_ROOT - 1)).toEqual([]);
});
test("a_bound_or_count_that_is_not_a_whole_number_refuses_the_start", () => {
  for (const maxDepth of [Number.NaN, 1.5, -1, Number.POSITIVE_INFINITY])
    expect(startRuleProblems({ ...rules, maxDepth }, person, "builder", 0, 0)).not.toEqual([]);
  for (const maxLive of [Number.NaN, 2.5, 0, Number.POSITIVE_INFINITY])
    expect(startRuleProblems({ ...rules, maxLive }, person, "builder", 0, 0)).not.toEqual([]);
  for (const count of [Number.NaN, 0.5, -1]) {
    expect(startRuleProblems(rules, person, "builder", count, 0)).not.toEqual([]);
    expect(startRuleProblems(rules, person, "builder", 0, count)).not.toEqual([]);
  }
});
