import { expect, test } from "bun:test";
import { BRIEF_LIMIT, parseFromRunner, parseToRunner, type Start } from "#core";

const START: Start = {
  type: "start",
  session: "r-3m8qk2",
  project: "demo",
  task: "k-3m8qk2",
  agent: "claude-code",
  brief: "lodge: do the task",
  token: "lodge_abcDEF123-_",
  mode: "default",
  starter: "person",
  root: "k-3m8qk2",
  depth: 0,
};
const refusal = (value: unknown) => parseToRunner(JSON.stringify(value));

test.each<[string, Record<string, unknown>, Record<string, unknown>]>([
  [
    "an unknown field named like a known one",
    { "depth: hostile\n\u001b[2J": 1 },
    { problem: "unknown-field", field: null, why: "unknown field" },
  ],
  ["an unknown field named frame", { "frame: x": 1 }, { problem: "unknown-field", field: null }],
  ["a depth above the most", { depth: 3 }, { problem: "invalid", field: "depth" }],
  ["a missing token", { token: undefined }, { problem: "missing", field: "token" }],
  ["an empty brief", { brief: "" }, { problem: "invalid", field: "brief" }],
  [
    "a brief over 1 MiB",
    { brief: "x".repeat(BRIEF_LIMIT + 1) },
    { problem: "too-long", field: "brief" },
  ],
])("a_refusal_carries_its_code %p", (_name, changes, expected) => {
  const parsed = refusal({ ...START, ...changes });
  expect(parsed).toMatchObject({
    kind: "refused",
    type: "start",
    session: "r-3m8qk2",
    ...expected,
  });
});
test("the_session_of_a_refused_frame_is_given_only_when_it_is_an_r_id", () => {
  expect(refusal({ ...START, session: "lodge_secret", depth: 9 })).toMatchObject({
    kind: "refused",
    session: null,
  });
  expect(refusal({ type: "launch", session: "r-3m8qk2" })).toMatchObject({
    problem: "type",
    type: null,
    field: null,
  });
});
test("frame_level_refusals_carry_no_type_field_or_session", () => {
  for (const text of ["not json", "[]", "x".repeat(3 * 1024 * 1024)])
    expect(parseFromRunner(text)).toMatchObject({
      kind: "refused",
      problem: "frame",
      type: null,
      field: null,
      session: null,
    });
});
