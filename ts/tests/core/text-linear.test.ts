import { expect, test } from "bun:test";
import { rstrip, splitWords, strip } from "#core";

const RUN = " ".repeat(200_000);
const BUDGET_MS = 3 * 50;
function timed<T>(work: () => T): { value: T; ms: number } {
  const start = performance.now();
  const value = work();
  return { value, ms: performance.now() - start };
}
test("strip_and_rstrip_walk_a_run_of_spaces_once", () => {
  const stripped = timed(() => strip(`x${RUN}y`));
  const trimmed = timed(() => rstrip(`x${RUN}y`));
  const words = timed(() => splitWords(`x${RUN}y`));
  console.log(`strip ${stripped.ms} ms, rstrip ${trimmed.ms} ms, splitWords ${words.ms} ms`);
  expect(stripped.value).toBe(`x${RUN}y`);
  expect(trimmed.value).toBe(`x${RUN}y`);
  expect(words.value).toEqual(["x", "y"]);
  expect(Math.max(stripped.ms, trimmed.ms, words.ms)).toBeLessThan(BUDGET_MS);
});
test("strip_removes_every_python_space_at_both_edges_and_nothing_inside", () => {
  const spaces = "\t\n\v\f\r\x1c\x1d\x1e\x1f \x85\xa0       　";
  expect(strip(`${spaces}a${spaces}b${spaces}`)).toBe(`a${spaces}b`);
  expect(rstrip(`${spaces}a${spaces}`)).toBe(`${spaces}a`);
  expect(strip(spaces)).toBe("");
  expect(strip("​a​")).toBe("​a​");
});
