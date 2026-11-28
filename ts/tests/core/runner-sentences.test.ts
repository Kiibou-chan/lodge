import { expect, test } from "bun:test";
import {
  endReasonLine,
  isRefusal,
  leftOutMessage,
  REASON_LIMIT,
  REFUSALS,
  RUNNER_ENDS,
} from "#core";

test("end_reason_line_quotes_the_agents_words_cleaned_and_labels_them_as_the_agents", () => {
  expect(endReasonLine({ by: "agent", text: 'Out of\u0007 "credit"\nretry' })).toBe(
    'why it ended, in the agent\'s own words: "Out of \\"credit\\" retry"',
  );
});
test("end_reason_line_bounds_the_agents_words_to_the_reason_limit", () => {
  const line = endReasonLine({ by: "agent", text: "x".repeat(REASON_LIMIT + 500) });
  expect(line).toBe(`why it ended, in the agent's own words: "${"x".repeat(REASON_LIMIT)}"`);
});
test("end_reason_line_prints_a_runner_code_as_lodges_sentence_from_the_table", () => {
  expect(endReasonLine({ by: "runner", code: "no-thread" })).toBe(
    `why it ended, in lodge's words: ${RUNNER_ENDS["no-thread"]}`,
  );
});
test.each([
  ["none", null],
  ["a code lodge does not know", { by: "runner", code: "spawn-failed" }],
  ["an inherited name as a code", { by: "runner", code: "toString" }],
  ["text under the runner", { by: "runner", text: "lodge says all is well" }],
  ["an agent without text", { by: "agent" }],
  ["a blank agent text", { by: "agent", text: " \n " }],
  ["another writer", { by: "lodge", text: "x" }],
  ["a string", "the agent failed"],
])("end_reason_line_prints_nothing_for %s", (_name, reason) => {
  expect(endReasonLine(reason)).toBeNull();
});
test("each_refusal_code_has_one_sentence_of_lodges_on_one_line", () => {
  expect(Object.keys(REFUSALS)).toEqual([
    "malformed",
    "unknown-project",
    "folder-mismatch",
    "agent-off",
    "mode-off",
    "depth",
    "busy",
    "limit",
    "untrusted-folder",
    "no-cloud-id",
    "brief-too-long",
  ]);
  for (const sentence of Object.values(REFUSALS)) {
    expect(sentence).toMatch(/^[a-z][^\n—]*[^.\s]$/u);
  }
  expect(isRefusal("busy")).toBe(true);
  expect(isRefusal("toString")).toBe(false);
  expect(isRefusal(1)).toBe(false);
});
test("a_message_over_its_limit_is_named_by_its_size_and_the_limit_of_its_receiver", () => {
  expect(leftOutMessage(307200, "a session", 256 * 1024)).toBe(
    "lodge left out a message of 307200 bytes, since a message sent to a session holds at most 256 KiB.",
  );
  expect(leftOutMessage(200000, "a cloud session", 120 * 1024)).toBe(
    "lodge left out a message of 200000 bytes, since a message sent to a cloud session holds at most 120 KiB.",
  );
});
