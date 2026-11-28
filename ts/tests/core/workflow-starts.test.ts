import { expect, test } from "bun:test";
import { MAX_DEPTH, type StartRules, startRuleProblems } from "#core";

const rules: StartRules = {
  mayStartRoles: {
    coordinator: ["task-coordinator", "planner", "reviewer", "builder", "rechecker"],
    "task-coordinator": ["planner", "reviewer", "builder", "rechecker"],
  },
  maxDepth: 2,
  maxLive: 4,
};
const person = { person: true, role: null, depth: 0 };

test("a_person_starts_any_role", () => {
  expect(startRuleProblems(rules, person, "coordinator", 0)).toEqual([]);
  expect(startRuleProblems(rules, person, "anything-at-all", 0)).toEqual([]);
});
test("an_agent_role_starts_only_the_roles_listed_under_it", () => {
  const coordinator = { person: false, role: "coordinator", depth: 1 };
  expect(startRuleProblems(rules, coordinator, "builder", 1)).toEqual([]);
  expect(startRuleProblems(rules, coordinator, "coordinator", 1)).toHaveLength(1);
  const taskCoordinator = { person: false, role: "task-coordinator", depth: 2 };
  expect(startRuleProblems(rules, taskCoordinator, "task-coordinator", 1)[0]).toContain(
    "task-coordinator",
  );
  expect(
    startRuleProblems(rules, { person: false, role: "builder", depth: 1 }, "reviewer", 1),
  ).toHaveLength(1);
});
test("a_plain_session_starts_no_step_run", () => {
  const problems = startRuleProblems(rules, { person: false, role: null, depth: 1 }, "builder", 1);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("plain session");
});
test("a_role_named_like_an_object_key_lists_nothing", () => {
  for (const role of ["constructor", "toString", "__proto__", "hasOwnProperty"])
    expect(startRuleProblems(rules, { person: false, role, depth: 1 }, "builder", 0)).toHaveLength(
      1,
    );
});
test("depth_and_live_bound_the_start", () => {
  const coordinator = { person: false, role: "coordinator", depth: 3 };
  expect(startRuleProblems(rules, coordinator, "builder", 0)[0]).toContain("depth");
  expect(startRuleProblems(rules, { ...coordinator, depth: 2 }, "builder", 3)).toEqual([]);
  expect(startRuleProblems(rules, { ...coordinator, depth: 2 }, "builder", 4)[0]).toContain("4");
  const shallow = { ...rules, maxDepth: 0, maxLive: 1 };
  expect(startRuleProblems(shallow, { ...coordinator, depth: 1 }, "builder", 0)).toHaveLength(1);
  expect(startRuleProblems(shallow, person, "builder", 1)).toHaveLength(1);
  expect(startRuleProblems(shallow, person, "builder", 0)).toEqual([]);
});
test("start_rules_never_widen_step_4s_depth", () => {
  const wide = { ...rules, maxDepth: MAX_DEPTH + 3 };
  const deep = { person: false, role: "coordinator", depth: MAX_DEPTH + 1 };
  expect(startRuleProblems(wide, deep, "builder", 0)).toHaveLength(1);
  expect(startRuleProblems(wide, { ...deep, depth: MAX_DEPTH }, "builder", 0)).toEqual([]);
});
