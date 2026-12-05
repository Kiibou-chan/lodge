import { describe, expect, test } from "bun:test";
import { bunRanFiles, bunReportedFailure } from "../../server/builds/checks/testCommand.ts";

const output = [
  "bun test v1.4.4",
  "tests/draft cases.test.ts:",
  "(fail) sorts seeds",
  "tests/labels.test.ts:",
  "(pass) labels peas",
  " 1 pass",
  " 1 fail",
  "Ran 2 tests across 2 files.",
].join("\n");
const files = ["tests/draft cases.test.ts", "tests/labels.test.ts"];

describe("Bun test evidence", () => {
  test("requires a test result from each named file", () => {
    expect(bunRanFiles(output, files)).toBe(true);
    expect(bunRanFiles(output.replace("(pass) labels peas", ""), files)).toBe(false);
    expect(bunRanFiles(output, [...files, "tests/missing.test.ts"])).toBe(false);
  });

  test("distinguishes a reported failure from a load error", () => {
    expect(bunReportedFailure(output)).toBe(true);
    expect(bunRanFiles(output + "\n 1 error", files)).toBe(false);
    expect(bunReportedFailure("error: could not load test file\n 1 fail")).toBe(false);
  });
});
