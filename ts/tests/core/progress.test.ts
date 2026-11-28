import { expect, test } from "bun:test";
import { effectiveBasis, goMove, type StepMove, sendBack, settle, successor } from "#core";
import { at, child, confirmed, facts, PLAN, review, TASK } from "./workflow-literals.ts";

const reviewAt = at("t-1", "review");

test("one_review_above_minor_sends_back_although_another_passes", () => {
  const position = at("p-1", "plan-review", 1, "plan");
  const settled = settle(
    PLAN,
    facts(PLAN, position, {
      reviews: [review(1, position, []), review(2, position, ["important"])],
      gives: new Set(["review"]),
    }),
  );
  expect(settled).toEqual({
    kind: "move",
    to: "plan-fix",
    basis: "reported",
    skipped: [],
    rests: [],
    claims: [],
  });
});
test("a_go_never_passes_children_done_with_a_child_open", () => {
  const position = at("p-1", "build", 1, "plan");
  const settled = goMove(
    PLAN,
    facts(PLAN, position, { children: [child("done", 4, "go"), child("review", 5, "reported")] }),
    "owner",
  );
  expect(settled.kind).toBe("stay");
  if (settled.kind === "stay") expect(settled.why.join(" ")).toContain("open");
});
test("send_back_reaches_any_earlier_step", () => {
  expect(sendBack(PLAN, "review", "mock")).toBe("mock");
  expect(sendBack(PLAN, "review", "review")).toBe("review");
  expect(sendBack(PLAN, "review", null)).toBe("fix");
  expect(sendBack(PLAN, "done", "plan")).toBe("plan");
  expect(sendBack(PLAN, "plan-review", "plan-fix")).toMatchObject({ step: "plan-review" });
  expect(sendBack(PLAN, "plan", null)).toMatchObject({ step: "plan" });
  expect(sendBack(PLAN, "review", "nowhere")).toMatchObject({ step: "review" });
  expect(sendBack(PLAN, "review", "done")).toMatchObject({ step: "review" });
  expect(sendBack(PLAN, "done", null)).toMatchObject({ step: "done" });
});
test("a_children_move_takes_the_weakest_basis", () => {
  const position = at("p-1", "build", 1, "plan");
  const settled = settle(
    PLAN,
    facts(PLAN, position, {
      children: [child("done", 4, "go"), child("done", 6, "checked"), child("done", 7, "reported")],
    }),
  );
  expect(settled).toEqual({
    kind: "move",
    to: "review",
    basis: "reported",
    skipped: [],
    rests: [4, 6, 7],
    claims: [],
  });
  const checked = settle(
    PLAN,
    facts(PLAN, position, { children: [child("done", 4, "go"), child("done", 6, "checked")] }),
  );
  expect(checked).toMatchObject({ kind: "move", basis: "checked" });
});
test("an_unconfirmed_relayed_go_counts_as_reported", () => {
  const move: StepMove = {
    task: "t-1",
    from: "review",
    to: "done",
    entry: 1,
    basis: "go",
    by: "builder",
    reason: null,
    skipped: [],
    relayed: 12,
    claims: [],
    rests: [],
    reverses: null,
    at: "2026-11-28T12:00:00Z",
  };
  for (const state of ["open", "flagged", "declined", "reversed", null] as const)
    expect(effectiveBasis(move, state, [])).toBe("reported");
  expect(effectiveBasis(move, "approved", [])).toBe("go");
  expect(effectiveBasis({ ...move, relayed: null }, null, [])).toBe("go");
  expect(effectiveBasis({ ...move, relayed: null, basis: "checked" }, null, [])).toBe("checked");
});
test("children_done_never_moves_with_no_child", () => {
  const settled = settle(PLAN, facts(PLAN, at("p-1", "build", 1, "plan")));
  expect(settled.kind).toBe("stay");
});
test("a_child_with_no_last_move_counts_as_reported", () => {
  const settled = settle(
    PLAN,
    facts(PLAN, at("p-1", "build", 1, "plan"), { children: [child("done", null, null)] }),
  );
  expect(settled).toEqual({
    kind: "move",
    to: "review",
    basis: "reported",
    skipped: [],
    rests: [],
    claims: [],
  });
});
test("enough_clean_reviews_pass_to_then", () => {
  const position = at("p-1", "plan-review", 1, "plan");
  const one = facts(PLAN, position, {
    reviews: [review(1, position, ["minor"])],
    gives: new Set(["review"]),
  });
  expect(settle(PLAN, one).kind).toBe("stay");
  const two = { ...one, reviews: [...one.reviews, review(2, position, [])] };
  expect(settle(PLAN, two)).toEqual({
    kind: "move",
    to: "build",
    basis: "reported",
    skipped: [],
    rests: [],
    claims: [],
  });
});
test("only_qualifying_reviews_count", () => {
  const clean = review(1, reviewAt, []);
  const unqualified = [
    { ...clean, uploader: null },
    { ...clean, findings: null },
    { ...clean, entry: 2 },
    { ...clean, step: null, entry: null },
    { ...clean, step: null, entry: null, uploader: { person: "ada" } },
    { ...clean, uploader: { run: "r-1", role: null, step: "review", entry: 1 } },
    { ...clean, uploader: { run: "r-1", role: "reviewer", step: "build", entry: 1 } },
    { ...clean, uploader: { run: "r-1", role: "reviewer", step: "review", entry: 2 } },
    { ...clean, uploader: { run: "r-1", role: "builder", step: "review", entry: 1 } },
  ];
  for (const r of unqualified)
    expect(
      settle(TASK, facts(TASK, reviewAt, { reviews: [r], gives: new Set(["review"]) })).kind,
    ).toBe("stay");
  const byPerson = { ...clean, uploader: { person: "ada" } };
  expect(
    settle(TASK, facts(TASK, reviewAt, { reviews: [byPerson], gives: new Set(["review"]) })),
  ).toMatchObject({ kind: "move", to: "done" });
  const failing = { ...review(2, reviewAt, ["blocking"]), uploader: null };
  expect(
    settle(TASK, facts(TASK, reviewAt, { reviews: [failing], gives: new Set(["review"]) })).kind,
  ).toBe("stay");
});
test("the_threshold_reads_above_as_stricter_than_its_level", () => {
  const lenient = {
    ...TASK,
    steps: TASK.steps.map((s) =>
      s.name === "review"
        ? { ...s, movesOn: { kind: "findings", above: "important" } as const }
        : s,
    ),
  };
  const strict = {
    ...TASK,
    steps: TASK.steps.map((s) =>
      s.name === "review" ? { ...s, movesOn: { kind: "findings", above: "none" } as const } : s,
    ),
  };
  const withImportant = facts(lenient, reviewAt, {
    reviews: [review(1, reviewAt, ["important", "minor"])],
    gives: new Set(["review"]),
  });
  expect(settle(lenient, withImportant)).toMatchObject({ kind: "move", to: "done" });
  expect(
    settle(lenient, { ...withImportant, reviews: [review(1, reviewAt, ["blocking"])] }),
  ).toMatchObject({ kind: "move", to: "fix" });
  expect(
    settle(strict, { ...facts(strict, reviewAt), reviews: [review(1, reviewAt, ["minor"])] }),
  ).toMatchObject({ kind: "move", to: "fix" });
});
test("a_missing_output_holds_the_pass_but_not_the_send_back", () => {
  const position = at("p-1", "plan-review", 1, "plan");
  const passing = facts(PLAN, position, {
    reviews: [review(1, position, []), review(2, position, [])],
  });
  const stay = settle(PLAN, passing);
  expect(stay.kind).toBe("stay");
  if (stay.kind === "stay") expect(stay.why.join(" ")).toContain("review");
  expect(settle(PLAN, { ...passing, reviews: [review(3, position, ["blocking"])] })).toMatchObject({
    kind: "move",
    to: "plan-fix",
  });
});
test("go_and_next_steps_never_settle_by_themselves", () => {
  expect(
    settle(PLAN, facts(PLAN, at("p-1", "mock", 1, "plan"), { gives: new Set(["mock"]) })).kind,
  ).toBe("stay");
  expect(settle(TASK, facts(TASK, at("t-1", "build"), { gives: new Set(["report"]) })).kind).toBe(
    "stay",
  );
  expect(settle(TASK, facts(TASK, at("t-1", "done"))).kind).toBe("stay");
});
test("a_go_overrides_findings_and_next_but_not_gives_or_checked_items", () => {
  const mock = at("p-1", "mock", 1, "plan");
  expect(goMove(PLAN, facts(PLAN, mock), "agent").kind).toBe("stay");
  expect(goMove(PLAN, facts(PLAN, mock, { gives: new Set(["mock"]) }), "owner")).toEqual({
    kind: "move",
    to: "plan",
    basis: "go",
    skipped: [],
    rests: [],
    claims: [],
  });
  const failed = facts(TASK, reviewAt, {
    reviews: [review(1, reviewAt, ["blocking"])],
    gives: new Set(["review"]),
  });
  expect(goMove(TASK, failed, "agent")).toMatchObject({ kind: "move", to: "done", basis: "go" });
  const checkedBuild = TASK.steps.map((s) =>
    s.name === "build" ? { ...s, requires: "checked" as const } : s,
  );
  const checkedTask = { ...TASK, steps: checkedBuild };
  const build = at("t-1", "build");
  const reported = facts(checkedTask, build, { gives: new Set(["report"]) });
  expect(goMove(checkedTask, reported, "agent").kind).toBe("stay");
  const done = {
    ...reported,
    checks: [confirmed(build, "committed", "commit", 1), confirmed(build, "pushed", "pushed", 2)],
  };
  expect(goMove(checkedTask, done, "agent")).toMatchObject({
    kind: "move",
    to: "review",
    basis: "go",
    claims: [1, 2],
  });
  expect(goMove(TASK, facts(TASK, at("t-1", "done")), "owner").kind).toBe("stay");
});
test("a_go_moves_a_plan_with_no_child_past_children_done", () => {
  expect(goMove(PLAN, facts(PLAN, at("p-1", "build", 1, "plan")), "owner")).toMatchObject({
    kind: "move",
    to: "review",
    basis: "go",
  });
});
test("the_successor_is_the_steps_then", () => {
  expect(successor(PLAN, "plan-review")).toBe("build");
  expect(successor(PLAN, "plan-fix")).toBe("plan-review");
  expect(successor(PLAN, "merge")).toBe("done");
  expect(successor(PLAN, "done")).toBe("done");
  expect(() => successor(PLAN, "nowhere")).toThrow("nowhere");
});
