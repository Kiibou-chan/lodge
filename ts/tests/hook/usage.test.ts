import { expect, test } from "bun:test";
import type { TokenCounts, Usage } from "#app";
import { totalUsage } from "#hook";

function assistant(id: string | null, model: string, usage: Record<string, unknown> | null) {
  const message: Record<string, unknown> = {
    role: "assistant",
    model,
    content: [],
  };
  if (id !== null) message["id"] = id;
  if (usage !== null) message["usage"] = usage;
  return JSON.stringify({ type: "assistant", message });
}
function counts(input: number, output: number, read: number, write: number) {
  return {
    input_tokens: input,
    output_tokens: output,
    cache_read_input_tokens: read,
    cache_creation_input_tokens: write,
  };
}
const user = JSON.stringify({
  type: "user",
  message: { role: "user", content: "made-up request" },
});

test("usage_totals_per_model_over_a_well_formed_transcript", () => {
  const text = [
    user,
    assistant("msg_a1", "model-large", counts(10, 20, 300, 40)),
    assistant("msg_a2", "model-small", counts(1, 2, 3, 4)),
    assistant("msg_a3", "model-large", counts(5, 6, 7, 8)),
    "",
  ].join("\n");
  expect(totalUsage(text)).toEqual({
    "model-large": { input: 15, output: 26, cacheRead: 307, cacheWrite: 48 },
    "model-small": { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 },
  });
});

test("usage_counts_a_message_once_when_its_id_repeats_across_lines", () => {
  const text = [
    assistant("msg_b1", "model-large", counts(10, 1, 100, 10)),
    assistant("msg_b1", "model-large", counts(10, 30, 100, 10)),
    assistant("msg_b2", "model-large", counts(2, 2, 2, 2)),
  ].join("\n");
  expect(totalUsage(text)).toEqual({
    "model-large": { input: 12, output: 32, cacheRead: 102, cacheWrite: 12 },
  });
});

test("usage_skips_a_truncated_last_line", () => {
  const whole = assistant("msg_c1", "model-large", counts(1, 1, 1, 1));
  const cut = assistant("msg_c2", "model-large", counts(9, 9, 9, 9)).slice(0, 40);
  const one: TokenCounts = { input: 1, output: 1, cacheRead: 1, cacheWrite: 1 };
  expect(totalUsage(`${whole}\n${cut}`)).toEqual({ "model-large": one });
});

test("usage_skips_lines_without_usage_or_model_and_reads_missing_counts_as_zero", () => {
  const text = [
    user,
    assistant("msg_d1", "model-large", null),
    JSON.stringify({
      type: "assistant",
      message: { id: "msg_d2", usage: counts(5, 5, 5, 5) },
    }),
    JSON.stringify({ type: "summary", summary: "made-up summary" }),
    "not json at all",
    "[1, 2]",
    "null",
    assistant("msg_d3", "model-small", {
      input_tokens: 7,
      output_tokens: "many",
    }),
    assistant("msg_d4", "model-small", {
      input_tokens: -3,
      output_tokens: 1.5,
    }),
  ].join("\n");
  expect(totalUsage(text)).toEqual({
    "model-small": { input: 7, output: 0, cacheRead: 0, cacheWrite: 0 },
  });
});

test("usage_counts_each_line_without_an_id", () => {
  const line = assistant(null, "model-large", counts(1, 2, 3, 4));
  expect(totalUsage(`${line}\r\n${line}\r\n`)).toEqual({
    "model-large": { input: 2, output: 4, cacheRead: 6, cacheWrite: 8 },
  });
});

test("usage_of_an_empty_transcript_is_no_models", () => {
  const none: Usage = {};
  expect(totalUsage("")).toEqual(none);
  expect(totalUsage(`${user}\n`)).toEqual({});
});

test("usage_keeps_any_model_name_as_its_own_key", () => {
  const totals = totalUsage(assistant("msg_e1", "__proto__", counts(1, 0, 0, 0)));
  expect(Object.keys(totals)).toEqual(["__proto__"]);
  expect(Object.getPrototypeOf(totals)).toBe(Object.prototype);
});
