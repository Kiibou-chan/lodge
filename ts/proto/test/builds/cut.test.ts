import { expect, test } from "bun:test";
import { cut } from "../../server/builds/cut.ts";

test("a text within the limit stays as it is", () => {
  expect(cut("Sorted.", 10)).toBe("Sorted.");
});

test("a longer text is cut at the limit and says so", () => {
  expect(cut("Sorted the seeds.", 6)).toBe("Sorted (cut here: the text is longer)");
});
