import { expect, test } from "bun:test";
import { checkWorkflow, parseWorkflow, type Workflow, type WorkflowProblem } from "#core";

function problems(text: string): readonly WorkflowProblem[] {
  const result = parseWorkflow(text);
  return Array.isArray(result) ? result : checkWorkflow(result as Workflow);
}
function refuses(text: string, step: string | null, fragment: string): void {
  const found = problems(text);
  if (!found.some((p) => p.step === step && p.message.includes(fragment)))
    throw new Error(`no ${JSON.stringify(fragment)} at ${step} in ${JSON.stringify(found)}`);
}
function clean(text: string): void {
  expect(problems(text)).toEqual([]);
}
const TASK = "kind: task\nsteps:\n";
const PLAN = "kind: plan\nsteps:\n";

test("a_malformed_duplicate_or_done_step_name_is_refused", () => {
  refuses(`${TASK}  - name: Build\n`, "Build", "malformed step name 'Build'");
  refuses(`${TASK}  - name: ${"a".repeat(33)}\n`, "a".repeat(33), "malformed step name");
  refuses(`${TASK}  - name: build\n  - name: build\n`, "build", "duplicate step name 'build'");
  refuses(`${TASK}  - name: done\n`, "done", "no step may be named 'done'");
});
test("an_edge_to_a_step_that_does_not_exist_is_refused", () => {
  refuses(`${TASK}  - {name: build, then: ship}\n`, "build", "'then' names no step: 'ship'");
  refuses(
    `${TASK}  - {name: build, moves_on: go, acts: owner, on_fail: redo}\n`,
    "build",
    "'on_fail' names no step: 'redo'",
  );
  refuses(
    `${TASK}  - {name: build, moves_on: go, acts: owner, on_fail: done}\n`,
    "build",
    "'on_fail' names no step: 'done'",
  );
});
test("a_then_back_to_an_earlier_step_from_a_step_that_is_not_a_fix_step_is_refused", () => {
  refuses(`${TASK}  - name: a\n  - {name: b, then: a}\n`, "b", "'then' must name a later step");
  refuses(`${TASK}  - {name: a, then: a}\n`, "a", "'then' must name a later step");
});
test("an_on_fail_to_a_later_step_that_a_then_names_is_refused", () => {
  refuses(
    `${TASK}  - {name: a, acts: owner, moves_on: go, on_fail: b}\n  - name: b\n`,
    "a",
    "'on_fail' names 'b', a later step that a 'then' names",
  );
  refuses(
    `${TASK}  - {name: a, acts: owner, moves_on: go, on_fail: a}\n`,
    "a",
    "'on_fail' must name an earlier step or a fix step",
  );
});
test("a_fix_step_then_past_every_step_that_sends_it_work_is_refused", () => {
  refuses(
    `${TASK}  - {name: a, acts: owner, moves_on: go, on_fail: fix, then: b}\n  - {name: b, then: done}\n  - {name: fix, then: b}\n`,
    "fix",
    "a fix step's 'then' must name a step at or before 'a'",
  );
  refuses(
    `${TASK}  - {name: a, acts: owner, moves_on: go, on_fail: fix, then: b}\n  - {name: b, then: done}\n  - name: fix\n`,
    "fix",
    "a fix step's 'then' must name a step at or before 'a'",
  );
  clean(
    `${TASK}  - {name: a, acts: owner, moves_on: go, on_fail: fix, then: b}\n  - {name: b, then: done}\n  - {name: fix, then: a}\n`,
  );
});
test("a_step_no_path_reaches_is_refused", () => {
  refuses(`${TASK}  - {name: a, then: done}\n  - name: b\n`, "b", "no path from 'a' reaches it");
});
test("a_step_with_no_path_to_done_is_refused", () => {
  refuses(
    `${TASK}  - {name: a, acts: owner, moves_on: go, on_fail: fix, then: done}\n  - {name: fix, then: a}\n  - {name: lost, then: done}\n`,
    "lost",
    "no path from 'a' reaches it",
  );
  const cycle = problems(`${TASK}  - {name: a, then: b}\n  - {name: b, then: a}\n`);
  expect(cycle).toContainEqual({ step: "a", message: "no path from it reaches 'done'" });
  expect(cycle).toContainEqual({ step: "b", message: "no path from it reaches 'done'" });
});
test("on_fail_on_a_step_that_moves_on_next_is_refused", () => {
  refuses(`${TASK}  - name: a\n  - {name: b, on_fail: a}\n`, "b", "'on_fail' on a 'next' step");
});
test("a_findings_threshold_without_review_in_gives_is_refused", () => {
  refuses(
    `${TASK}  - {name: a, moves_on: {no_findings_above: minor}, gives: [report]}\n`,
    "a",
    "'no_findings_above' needs 'review' in 'gives'",
  );
});
test("children_done_in_a_task_document_is_refused", () => {
  refuses(
    `${TASK}  - {name: a, moves_on: {check: children_done}}\n`,
    "a",
    "'children_done' only in a 'plan'",
  );
  clean(`${PLAN}  - {name: a, moves_on: {check: children_done}}\n`);
});
test("go_without_a_person_and_a_person_role_off_a_go_step_are_refused", () => {
  refuses(`${TASK}  - {name: a, moves_on: go}\n`, "a", "'go' needs 'acts' to name a person");
  refuses(`${TASK}  - {name: a, moves_on: go, acts: builder}\n`, "a", "'go' needs 'acts'");
  refuses(`${TASK}  - {name: a, acts: owner}\n`, "a", "person role 'owner' only on a 'go' step");
  clean(`${TASK}  - {name: a, moves_on: go, acts: 'person:ada'}\n`);
});
test("starts_lodge_or_suggest_without_an_agent_role_is_refused", () => {
  refuses(`${TASK}  - {name: a, starts: lodge}\n`, "a", "'starts: lodge' needs an agent role");
  refuses(
    `${TASK}  - {name: a, starts: suggest, acts: owner, moves_on: go}\n`,
    "a",
    "'starts: suggest' needs an agent role",
  );
  clean(`${TASK}  - {name: a, starts: lodge, acts: builder}\n`);
});
test("requires_checked_without_a_checked_item_is_refused", () => {
  refuses(
    `${TASK}  - {name: a, requires: checked, checklist: [tests pass]}\n`,
    "a",
    "'requires: checked' needs a checklist item with a 'check'",
  );
  clean(`${TASK}  - {name: a, requires: checked, checklist: [{item: c, check: commit}]}\n`);
});
test("an_artefact_kind_outside_the_list_is_refused_by_name", () => {
  refuses(
    `${TASK}  - {name: a, takes: [binary]}\n`,
    "a",
    "unknown artefact kind 'binary' in 'takes'",
  );
  refuses(
    `${TASK}  - {name: a, gives: [plan, diff]}\n`,
    "a",
    "unknown artefact kind 'diff' in 'gives'",
  );
  clean(`${TASK}  - {name: a, takes: [mock, plan, brief, other], gives: [report]}\n`);
});
test("a_runs_on_outside_its_forms_is_refused_by_name", () => {
  refuses(`${TASK}  - {name: a, runs_on: laptop}\n`, "a", "unknown 'runs_on' value 'laptop'");
  refuses(`${TASK}  - {name: a, runs_on: 'runner:laptop'}\n`, "a", "unknown 'runs_on' value");
  for (const ok of ["server", "any-runner", "cloud", "runner:m-0tn1e8"])
    clean(`${TASK}  - {name: a, runs_on: '${ok}'}\n`);
});
test("a_malformed_or_reserved_acts_name_is_refused", () => {
  refuses(
    `${TASK}  - {name: a, acts: 'person:Ada', moves_on: go}\n`,
    "a",
    "malformed person 'Ada'",
  );
  refuses(`${TASK}  - {name: a, acts: 'Builder'}\n`, "a", "malformed agent role 'Builder'");
  refuses(
    `${TASK}  - {name: a, acts: 'role:builder'}\n`,
    "a",
    "malformed agent role 'role:builder'",
  );
});
test("a_checklist_item_text_that_is_hidden_blank_padded_or_repeated_is_refused", () => {
  refuses(`${TASK}  - {name: a, checklist: ["ok\\u200b"]}\n`, "a", "checklist item 'ok\\u200b'");
  refuses(`${TASK}  - {name: a, checklist: [" ok"]}\n`, "a", "checklist item ' ok'");
  refuses(`${TASK}  - {name: a, checklist: [""]}\n`, "a", "checklist item ''");
  refuses(
    `${TASK}  - {name: a, checklist: [x, {item: x, check: commit}]}\n`,
    "a",
    "duplicate checklist item 'x'",
  );
});
test("start_names_lodge_person_roles_and_malformed_roles_are_refused", () => {
  const start = (body: string) => `${TASK}  - name: a\nstart:\n  may_start:\n${body}`;
  refuses(start("    lodge: [builder]\n"), null, "'may_start' key 'lodge' is not an agent role");
  refuses(start("    owner: [builder]\n"), null, "'may_start' key 'owner' is not an agent role");
  refuses(start("    coordinator: [lodge]\n"), null, "role 'lodge' listed under 'coordinator'");
  refuses(start("    coordinator: [Builder]\n"), null, "role 'Builder' listed under 'coordinator'");
  refuses(start("    __proto__: [builder]\n"), null, "'may_start' key '__proto__'");
});
test("start_bounds_outside_step_four_limits_are_refused", () => {
  refuses(`${TASK}  - name: a\nstart:\n  max_depth: 3\n`, null, "'max_depth' must be from 0 to 2");
  refuses(`${TASK}  - name: a\nstart:\n  max_live: 5\n`, null, "'max_live' must be from 1 to 4");
  refuses(`${TASK}  - name: a\nstart:\n  max_live: 0\n`, null, "'max_live' must be from 1 to 4");
});
test("a_workflow_literal_is_checked_without_the_parser", () => {
  const literal: Workflow = {
    kind: "task",
    steps: [
      {
        name: "a",
        acts: { kind: "agent", role: "lodge" },
        movesOn: { kind: "next" },
        reviews: 9,
        starts: "hand",
        runsOn: "any-runner",
        takes: [],
        gives: [],
        onFail: null,
        // biome-ignore lint/suspicious/noThenProperty: a step name, never a function.
        then: "done",
        checklist: [],
        requires: "reported",
      },
    ],
    start: { mayStartRoles: { coordinator: ["builder"] }, maxDepth: -1, maxLive: 4 },
  };
  const found = checkWorkflow(literal).map((p) => p.message);
  expect(found).toContain("'lodge' is reserved, not an agent role");
  expect(found).toContain("'reviews' must be 1 on a step without 'no_findings_above'");
  expect(found).toContain("'max_depth' must be from 0 to 2");
});
test("a_findings_threshold_with_nowhere_to_send_failing_work_is_refused", () => {
  refuses(
    `${TASK}  - {name: a, moves_on: {no_findings_above: none}, gives: [review]}\n`,
    "a",
    "'no_findings_above' needs an 'on_fail'",
  );
});
