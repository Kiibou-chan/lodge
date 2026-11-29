import { afterAll, expect, test } from "bun:test";
import { parse } from "#cli";
import { cleanupProjects } from "../e2e/project.ts";
import { answer, clientHarness } from "./client-support.ts";

afterAll(cleanupProjects);

test("check_parses_and_requires_a_task", () => {
  expect(parse(["task", "check", "k-child0"], "test")).toEqual({
    kind: "task",
    verb: "check",
    id: "k-child0",
  });
  expect(parse(["task", "check"], "test")).toMatchObject({ kind: "exit", code: 2 });
});
test("check_prints_outcomes_reasons_and_settling_without_terminal_controls", async () => {
  const { invoke } = await clientHarness();
  let body: unknown;
  const result = await invoke(
    async (request) => {
      body = await (request as Request).json();
      return answer({
        result: {
          checks: [
            {
              item: "Commit\nforged",
              kind: "commit",
              outcome: "unknown",
              reason: "missing\u001b[0m",
              settings: 12,
            },
          ],
          settled: "conflict",
        },
      });
    },
    "t",
    ["task", "check", "k-child0"],
  );
  expect(body).toMatchObject({ id: "k-child0" });
  expect(result).toEqual({
    code: 0,
    err: "",
    out: "Commit forged · commit: unknown · missing[0m · settings 12\nsettled: conflict\n",
  });
});
