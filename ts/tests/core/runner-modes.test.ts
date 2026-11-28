import { expect, test } from "bun:test";
import { MAX_DEPTH, MODES, modeRank } from "#core";

test("modes_are_ranked_narrow_to_wide", () => {
  expect(MODES).toEqual({
    "claude-code": ["default", "acceptEdits"],
    codex: ["read-only", "workspace-write"],
    cloud: [],
  });
  expect(modeRank("claude-code", "default")).toBe(0);
  expect(modeRank("claude-code", "acceptEdits")).toBe(1);
  expect(modeRank("codex", "read-only")).toBe(0);
  expect(modeRank("codex", "workspace-write")).toBe(1);
});
test.each([
  ["claude-code", "bypassPermissions"],
  ["claude-code", "read-only"],
  ["codex", "danger-full-access"],
  ["codex", "default"],
  ["cloud", ""],
  ["claude-code", ""],
  ["claude-code", "toString"],
] as const)("mode_outside_modes_has_no_rank %p %p", (kind, mode) => {
  expect(modeRank(kind, mode)).toBeNull();
});
test("depth_limit", () => {
  expect(MAX_DEPTH).toBe(2);
});
