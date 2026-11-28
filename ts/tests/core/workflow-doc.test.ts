import { expect, test } from "bun:test";
import {
  checkWorkflow,
  DEFAULT_PLAN,
  DEFAULT_TASK,
  defaultWorkflow,
  parseWorkflow,
  type Step,
  type Workflow,
  type WorkflowProblem,
} from "#core";

function parsed(text: string): Workflow {
  const result = parseWorkflow(text);
  if (Array.isArray(result)) throw new Error(JSON.stringify(result));
  return result as Workflow;
}
function problems(text: string): readonly WorkflowProblem[] {
  const result = parseWorkflow(text);
  return Array.isArray(result) ? result : checkWorkflow(result as Workflow);
}
function refuses(text: string, step: string | null, fragment: string): void {
  const found = problems(text);
  expect(found.some((p) => p.step === step && p.message.includes(fragment))).toBe(true);
}
const ONE = "kind: task\nsteps:\n  - name: build\n";
const REVIEW =
  "  - {name: review, acts: reviewer, gives: [review], moves_on: {no_findings_above: minor}, on_fail: build}\n";

test("the_default_plan_parses_and_checks_clean", () => {
  const plan = parsed(DEFAULT_PLAN);
  expect(checkWorkflow(plan)).toEqual([]);
  expect(plan.kind).toBe("plan");
  expect(plan.steps.map((s) => s.name)).toEqual([
    "mock",
    "plan",
    "plan-review",
    "plan-fix",
    "build",
    "review",
    "fix",
    "merge",
  ]);
  expect(defaultWorkflow("plan")).toEqual(plan);
});
test("the_default_task_parses_and_checks_clean", () => {
  const task = parsed(DEFAULT_TASK);
  expect(checkWorkflow(task)).toEqual([]);
  expect(task.steps.map((s) => [s.name, s.onPass])).toEqual([
    ["build", "review"],
    ["review", "done"],
    ["fix", "recheck"],
    ["recheck", "done"],
  ]);
  expect(task.start).toEqual({
    mayStartRoles: {
      coordinator: ["task-coordinator", "planner", "reviewer", "builder", "rechecker"],
      "task-coordinator": ["planner", "reviewer", "builder", "rechecker"],
    },
    maxDepth: 2,
    maxLive: 4,
  });
  expect(defaultWorkflow("task")).toEqual(task);
});
test("a_step_reads_every_default", () => {
  const { onPass, ...rest } = parsed(`${ONE}${REVIEW}`).steps[0] as Step;
  expect(onPass).toBe("review");
  expect(rest).toEqual({
    name: "build",
    acts: { kind: "lodge" },
    movesOn: { kind: "next" },
    reviews: 1,
    starts: "hand",
    runsOn: "any-runner",
    takes: [],
    gives: [],
    onFail: null,
    checklist: [],
    requires: "reported",
  });
  expect(parsed(`${ONE}${REVIEW}`).start).toEqual({ mayStartRoles: {}, maxDepth: 2, maxLive: 4 });
});
test("each_acts_form_reads_as_its_kind", () => {
  const steps = parsed(
    "kind: task\nsteps:\n  - {name: a, acts: owner, moves_on: go}\n  - {name: b, acts: member, moves_on: go}\n  - {name: c, acts: 'person:ada', moves_on: go}\n  - {name: d, acts: builder}\n  - {name: e, acts: reviewer, gives: [review], moves_on: {no_findings_above: minor}, on_fail: d}\n",
  ).steps.slice(0, 4);
  expect(steps.map((s) => s.acts)).toEqual([
    { kind: "person-role", role: "owner" },
    { kind: "person-role", role: "member" },
    { kind: "person", name: "ada" },
    { kind: "agent", role: "builder" },
  ]);
});
test("text_that_is_not_yaml_is_refused_with_its_line", () => {
  refuses("kind: task\nsteps: [\n", null, "line");
  refuses("kind: task\nkind: plan\nsteps: []\n", null, "duplicate key 'kind'");
});
test("a_document_that_is_not_a_mapping_is_refused", () => {
  refuses("- kind\n", null, "a mapping");
  refuses("", null, "a mapping");
});
test("an_unknown_top_level_key_is_refused_by_name", () => {
  refuses(`${ONE}version: 2\n`, null, "unknown key 'version'");
});
test("a_missing_or_unknown_kind_is_refused", () => {
  refuses("steps:\n  - name: build\n", null, "'kind' is required");
  refuses("kind: epic\nsteps:\n  - name: build\n", null, "unknown kind 'epic'");
});
test("steps_must_be_a_non_empty_list_of_mappings", () => {
  refuses("kind: task\n", null, "'steps' is required");
  refuses("kind: task\nsteps: []\n", null, "at least one step");
  refuses("kind: task\nsteps: build\n", null, "'steps' must be a list");
  refuses("kind: task\nsteps:\n  - build\n", null, "step 1 must be a mapping");
  refuses("kind: task\nsteps:\n  - acts: builder\n", null, "step 1 has no 'name'");
});
test("an_unknown_step_key_is_refused_by_name", () => {
  refuses(`${ONE}    run: rm -rf /\n`, "build", "unknown key 'run'");
});
test("an_unknown_value_of_a_closed_key_is_refused_by_name", () => {
  refuses(`${ONE}    starts: always\n`, "build", "unknown 'starts' value 'always'");
  refuses(`${ONE}    requires: signed\n`, "build", "unknown 'requires' value 'signed'");
  refuses(`${ONE}    moves_on: later\n`, "build", "unknown 'moves_on' value 'later'");
  refuses(`${ONE}    moves_on: {check: tests_pass}\n`, "build", "unknown check 'tests_pass'");
  refuses(
    `${ONE}    moves_on: {no_findings_above: blocking}\n    gives: [review]\n`,
    "build",
    "unknown threshold 'blocking'",
  );
  refuses(`${ONE}    moves_on: {after: review}\n`, "build", "unknown 'moves_on' key 'after'");
  refuses(
    `${ONE}    moves_on: {check: children_done, no_findings_above: none}\n`,
    "build",
    "exactly one key",
  );
});
test("a_value_of_the_wrong_shape_is_refused", () => {
  refuses(`${ONE}    takes: mock\n`, "build", "'takes' must be a list");
  refuses(`${ONE}    gives:\n`, "build", "'gives' must be a list");
  refuses(`${ONE}    then: [review]\n`, "build", "'then' must be a text");
  refuses(`${ONE}    acts: {role: builder}\n`, "build", "'acts' must be a text");
});
test("reviews_is_an_integer_from_one_to_five_written_plainly", () => {
  const findings = `${ONE}  - name: review\n    acts: reviewer\n    gives: [review]\n    moves_on: {no_findings_above: none}\n    on_fail: build\n`;
  expect(parsed(`${findings}    reviews: 3\n`).steps[1]?.reviews).toBe(3);
  for (const bad of ["0", "6", "02", "2.0", "'2 '", "two", "-1"])
    refuses(`${findings}    reviews: ${bad}\n`, "review", "'reviews' must be");
});
test("reviews_on_a_step_without_a_findings_threshold_is_refused", () => {
  refuses(`${ONE}    reviews: 1\n`, "build", "'reviews' only on a 'no_findings_above' step");
});
test("a_checklist_item_reads_as_text_or_item_with_check", () => {
  const step = parsed(
    `${ONE}    checklist:\n      - tests pass\n      - {item: pushed, check: pushed}\n${REVIEW}`,
  ).steps[0];
  expect(step?.checklist).toEqual([
    { item: "tests pass", check: null },
    { item: "pushed", check: "pushed" },
  ]);
});
test("a_checklist_item_of_an_unknown_form_is_refused", () => {
  refuses(
    `${ONE}    checklist:\n      - {item: x, check: deployed}\n`,
    "build",
    "unknown check 'deployed'",
  );
  refuses(
    `${ONE}    checklist:\n      - {item: x, run: make}\n`,
    "build",
    "unknown checklist key 'run'",
  );
  refuses(`${ONE}    checklist:\n      - {check: commit}\n`, "build", "has no 'item'");
  refuses(`${ONE}    checklist:\n      - [a, b]\n`, "build", "checklist item 1 must be");
});
test("start_keys_outside_the_form_are_refused_by_name", () => {
  refuses(`${ONE}start:\n  max_total: 3\n`, null, "unknown 'start' key 'max_total'");
  refuses(`${ONE}start: open\n`, null, "'start' must be a mapping");
  refuses(`${ONE}start:\n  may_start:\n    coordinator: planner\n`, null, "must be a list");
});
test("start_bounds_are_integers_written_plainly", () => {
  const start = parsed(`${ONE}${REVIEW}start:\n  max_depth: 0\n  max_live: 1\n`).start;
  expect([start.maxDepth, start.maxLive]).toEqual([0, 1]);
  refuses(`${ONE}start:\n  max_depth: 1.5\n`, null, "'max_depth' must be");
  refuses(`${ONE}start:\n  max_live: ''\n`, null, "'max_live' must be");
  refuses(
    `${ONE}start:\n  max_depth: 02\n`,
    null,
    "'max_depth' must be an integer written in digits",
  );
  refuses(
    `${ONE}start:\n  max_live: +1\n`,
    null,
    "'max_live' must be an integer written in digits",
  );
});
test("a_problem_quotes_what_it_names_escaped_and_bounded", () => {
  const found = problems(`${ONE}    "a\\u202e${"x".repeat(200)}": 1\n`);
  const message = found[0]?.message ?? "";
  expect(message).toContain("\\u202e");
  expect(message.length).toBeLessThan(120);
});
test("a_merge_key_or_a_typed_tag_is_refused_not_read", () => {
  refuses(
    "kind: task\nbase: &b {acts: owner}\nsteps:\n  - name: build\n    <<: *b\n",
    "build",
    "unknown key '<<'",
  );
  refuses(`${ONE}    reviews: !!int 2\n`, null, "unsupported tag");
});
test("parse_answers_a_workflow_only_when_its_meaning_checks", () => {
  const result = parseWorkflow("kind: task\nsteps:\n  - {name: a, then: a}\n");
  expect(Array.isArray(result)).toBe(true);
  expect(result).toContainEqual({ step: "a", message: "'then' must name a later step or 'done'" });
});
test("a_document_over_its_size_or_step_bound_is_refused_before_it_is_read", () => {
  const steps = Array.from(
    { length: 65 },
    (_, i) => `  - {name: s${i}, acts: owner, moves_on: go}\n`,
  );
  const long = `kind: task\nsteps:\n${steps.join("")}`;
  const started = performance.now();
  const found = problems(long);
  const big = problems(`${ONE}# ${"x".repeat(64 * 1024)}\n`);
  const elapsed = performance.now() - started;
  expect(found).toEqual([
    { step: null, message: "a workflow has at most 64 steps; this one has 65" },
  ]);
  expect(big).toEqual([
    { step: null, message: "a workflow document is at most 65536 characters long" },
  ]);
  console.log(`over-bound documents refused in ${elapsed.toFixed(1)} ms`);
  expect(elapsed).toBeLessThan(1000);
  expect(problems(`kind: task\nsteps:\n${steps.slice(1).join("")}`)).toEqual([]);
});
test("a_hidden_character_anywhere_in_the_text_is_refused_with_its_line", () => {
  refuses("kind: task # note \u202e gnp\nsteps:\n  - name: a\n", null, "line 1");
  refuses(`${ONE}  # \u2066x\u2069\n`, null, "U+2066");
  refuses(`${ONE}    acts: build\u200ber\n`, null, "U+200B");
});
