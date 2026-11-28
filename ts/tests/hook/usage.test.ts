import { expect, test } from "bun:test";
import type { TokenCounts, Usage } from "#core";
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
  expect(totalUsage([text])).toEqual({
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
  expect(totalUsage([text])).toEqual({
    "model-large": { input: 12, output: 32, cacheRead: 102, cacheWrite: 12 },
  });
});

test("usage_skips_a_truncated_last_line", () => {
  const whole = assistant("msg_c1", "model-large", counts(1, 1, 1, 1));
  const cut = assistant("msg_c2", "model-large", counts(9, 9, 9, 9)).slice(0, 40);
  const one: TokenCounts = { input: 1, output: 1, cacheRead: 1, cacheWrite: 1 };
  expect(totalUsage([`${whole}\n${cut}`])).toEqual({ "model-large": one });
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
  expect(totalUsage([text])).toEqual({
    "model-small": { input: 7, output: 0, cacheRead: 0, cacheWrite: 0 },
  });
});

test("usage_counts_each_line_without_an_id", () => {
  const line = assistant(null, "model-large", counts(1, 2, 3, 4));
  expect(totalUsage([`${line}\r\n${line}\r\n`])).toEqual({
    "model-large": { input: 2, output: 4, cacheRead: 6, cacheWrite: 8 },
  });
});

test("usage_of_an_empty_transcript_is_no_models", () => {
  const none: Usage = {};
  expect(totalUsage([""])).toEqual(none);
  expect(totalUsage([`${user}\n`])).toEqual({});
});

test("usage_keeps_any_model_name_as_its_own_key", () => {
  const totals = totalUsage([assistant("msg_e1", "__proto__", counts(1, 0, 0, 0))]);
  expect(Object.keys(totals)).toEqual(["__proto__"]);
  expect(Object.getPrototypeOf(totals)).toBe(Object.prototype);
});

test("usage_strips_a_model_name_to_printable_characters_and_caps_its_length", () => {
  const text = [
    assistant("msg_f1", "model\u0000-\u001b[31mlarge ​", counts(1, 0, 0, 0)),
    assistant("msg_f2", `${"m".repeat(99)}\u{1f600}tail`, counts(2, 0, 0, 0)),
    assistant("msg_f3", "x".repeat(500), counts(3, 0, 0, 0)),
    assistant("msg_f4", "\u0000\u0007 ", counts(4, 0, 0, 0)),
  ].join("\n");
  const totals = totalUsage([text]);
  expect(Object.keys(totals)).toEqual(["model-[31mlarge", "m".repeat(99), "x".repeat(100)]);
  for (const model of Object.keys(totals)) {
    expect(model.length).toBeLessThanOrEqual(100);
    expect(model).not.toMatch(/[\p{C}\p{Zl}\p{Zp}]/u);
  }
});

test("usage_skips_the_synthetic_model_of_local_messages", () => {
  const text = [
    assistant("msg_g1", "<synthetic>", counts(0, 0, 0, 0)),
    assistant("msg_g2", "model-large", counts(1, 1, 1, 1)),
  ].join("\n");
  expect(Object.keys(totalUsage([text]))).toEqual(["model-large"]);
});

test("usage_names_at_most_fifty_models_the_first_seen", () => {
  const lines = Array.from({ length: 60 }, (_, i) =>
    assistant(`msg_h${i}`, `model-${i}`, counts(1, 0, 0, 0)),
  );
  const models = Object.keys(totalUsage([lines.join("\n")]));
  expect(models).toHaveLength(50);
  expect(models.at(-1)).toBe("model-49");
});

test("usage_of_a_repeated_id_under_two_models_keeps_the_last_line", () => {
  const text = [
    assistant("msg_i1", "model-large", counts(1, 1, 1, 1)),
    assistant("msg_i1", "model-small", counts(2, 2, 2, 2)),
  ].join("\n");
  expect(totalUsage([text])).toEqual({
    "model-small": { input: 2, output: 2, cacheRead: 2, cacheWrite: 2 },
  });
});

test("usage_keeps_each_total_a_safe_integer", () => {
  const big = Number.MAX_SAFE_INTEGER;
  const text = [
    assistant("msg_j1", "model-large", counts(big, 0, 0, 0)),
    assistant("msg_j2", "model-large", counts(big, 0, 0, 0)),
  ].join("\n");
  expect(totalUsage([text])["model-large"]?.input).toBe(big);
});

test("usage_totals_several_transcripts_per_model_counting_a_message_once", () => {
  const main = assistant("msg_m", "model-large", counts(1, 2, 3, 4));
  const agent = [
    assistant("msg_a", "model-large", counts(10, 20, 30, 40)),
    assistant("msg_b", "model-small", counts(1, 1, 1, 1)),
    assistant("msg_m", "model-large", counts(1, 2, 3, 4)),
  ].join("\n");
  expect(totalUsage([main, agent])).toEqual({
    "model-large": { input: 11, output: 22, cacheRead: 33, cacheWrite: 44 },
    "model-small": { input: 1, output: 1, cacheRead: 1, cacheWrite: 1 },
  });
});
