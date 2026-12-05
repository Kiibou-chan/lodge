import { describe, expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { plainChecks } from "../../server/builds/checks/plain.ts";
import { runIn } from "../../server/builds/checks/shell.ts";
import { at, checkpoint, scratch } from "./fixtures.ts";

describe("checkpoint checks", () => {
  test("passes the exact test filename as an argument and rejects startup failure", () =>
    scratch(async (folder) => {
      const file = "tests/draft cases.test.ts";
      await mkdir(join(folder, "tests"));
      await writeFile(join(folder, file), "");
      const context = { ...checkpoint(folder, [file]), testCommand: "bun test" };
      const commands: unknown[] = [];
      const checks = await plainChecks(
        context,
        async (_folder, command) => {
          commands.push(command);
          return { code: 1, output: "No tests found", timedOut: false };
        },
        () => ["bun", "test"],
      );
      expect({
        commands,
        findings: checks.find((check) => check.check === "tests-run")?.found.length,
      }).toEqual({ commands: [["bun", "test", "./tests/draft cases.test.ts"]], findings: 1 });
    }));

  test("flags outside writes in both the shape and folder checks", async () => {
    const context = checkpoint("/seed-shelf", [], "step");
    const path = "/neighbour/tests/sort.test.ts";
    const checks = await plainChecks({
      ...context,
      entries: [...context.entries, { at, kind: "write", path }],
    });
    for (const name of ["in-shape", "inside-folder"])
      expect(checks.find((check) => check.check === name)?.found[0]?.text).toContain(path);
  });
});

test("uses the approved test command independently of the builder's proposal", () =>
  scratch(async (folder) => {
    const file = "draft cases.test.ts";
    await writeFile(join(folder, file), "");
    const context = { ...checkpoint(folder, [file]), testCommand: "bun run proposed" };
    const seen: (readonly string[])[] = [];
    const checks = await plainChecks(
      context,
      async (_folder, command) => {
        seen.push(command);
        return {
          code: 1,
          output: `bun test v1.4.4\n\n${file}:\n(fail) sorts seeds\n\n 0 pass\n 1 fail\nRan 1 test across 1 file.\n`,
          timedOut: false,
        };
      },
      () => ["bun", "test"],
    );
    expect(seen).toEqual([["bun", "test", "./draft cases.test.ts"]]);
    expect(checks.find((check) => check.check === "tests-run")?.found).toEqual([]);
  }));

test("requires a tests checkpoint before writing a planned thing", async () => {
  const context = checkpoint("", ["seeds.ts"], "thing");
  const checks = await plainChecks(context);
  expect(checks.find((check) => check.check === "test-first")?.found[0]?.text).toContain(
    "no checkpoint for its tests",
  );
  const earlier = checkpoint("", ["seeds.test.ts"]);
  const retry = await plainChecks({ ...context, earlierPoints: [earlier.point] });
  expect(retry.find((check) => check.check === "test-first")?.found).toEqual([]);
});

test("verifies a real failing Bun test despite long output and an approved option", () =>
  scratch(async (folder) => {
    const file = "draft cases.test.ts";
    await writeFile(
      join(folder, file),
      `
      import { test, expect } from "bun:test";
      test("sorts seeds", () => {
        console.log("seed ".repeat(1000));
        expect("carrot").toBe("bean");
      });
    `,
    );
    const checks = await plainChecks(
      checkpoint(folder, [file]),
      (cwd, argv, options) =>
        runIn(cwd, argv, { ...options, isolate: false, deadline: () => () => {} }),
      () => ["bun", "test", "--max-concurrency=1"],
    );
    expect(checks.find((check) => check.check === "tests-run")?.found).toEqual([]);
  }));

test("uses earlier test files for a thing checkpoint without current test files", () =>
  scratch(async (folder) => {
    const file = "seeds.test.ts";
    await writeFile(join(folder, file), "");
    const context = checkpoint(folder, ["seeds.ts"], "thing");
    const checks = await plainChecks(
      { ...context, earlierPoints: [checkpoint(folder, [file]).point] },
      async (_cwd, argv) => ({
        code: 0,
        output: `bun test v1.4.4\n${argv[2]?.slice(2)}:\n(pass) sorts seeds\nRan 1 test across 1 file.\n`,
        timedOut: false,
      }),
      () => ["bun", "test"],
    );
    expect(checks.find((check) => check.check === "tests-run")?.found).toEqual([]);
  }));

test("a finding that has no test command, or a write outside the folder, says what to do", async () => {
  const context = checkpoint("/seed-shelf", ["sort.test.ts"]);
  const none = await plainChecks({ ...context, testCommand: null });
  expect(none.find((check) => check.check === "tests-run")?.found[0]?.text).toContain(
    "`tests-with`",
  );
  const step = checkpoint("/seed-shelf", [], "step");
  const outside = await plainChecks({
    ...step,
    entries: [...step.entries, { at, kind: "write", path: "/neighbour/sort.ts" }],
  });
  expect(outside.find((check) => check.check === "in-shape")?.found[0]?.text).toContain(
    "Write inside the folder.",
  );
});
