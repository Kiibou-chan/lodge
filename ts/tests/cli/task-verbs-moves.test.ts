import { afterAll, expect, test } from "bun:test";
import { parse } from "#cli";
import { cleanupProjects } from "../e2e/project.ts";
import { answer, clientHarness } from "./client-support.ts";

afterAll(cleanupProjects);

test("go_and_back_parse_the_persons_words_and_send_back_reason", () => {
  expect(
    parse(["task", "go", "k-child0", "--by", "ada", "--words", "Go ahead"], "test"),
  ).toMatchObject({ kind: "task", verb: "go", id: "k-child0", by: "ada", words: "Go ahead" });
  expect(
    parse(
      ["task", "back", "k-child0", "fix", "--reason", "Fix it", "--by", "ada", "--words", "Again"],
      "test",
    ),
  ).toMatchObject({ kind: "task", verb: "back", id: "k-child0", target: "fix", reason: "Fix it" });
});
test("a_command_move_needs_by_and_words_and_back_needs_a_reason", () => {
  for (const argv of [
    ["go", "k-child0"],
    ["go", "k-child0", "--by", "ada"],
    ["back", "k-child0", "--by", "ada", "--words", "Again"],
  ])
    expect(parse(["task", ...argv], "test")).toMatchObject({ kind: "exit", code: 2 });
});

test("go_relays_the_words_and_reports_a_parent_settle_conflict", async () => {
  const { invoke } = await clientHarness();
  let body: unknown;
  const result = await invoke(
    async (request) => {
      body = await (request as Request).json();
      return answer({ result: { seq: 12, state: "flagged", problems: [], settled: "conflict" } });
    },
    "t",
    ["task", "go", "k-ch1d00", "--by", "ada", "--words", "Go ahead"],
  );
  expect(body).toMatchObject({
    act: "go",
    person: "ada",
    task: "k-ch1d00",
    words: "Go ahead",
    payload: { task: "k-ch1d00" },
  });
  expect(result).toEqual({ code: 0, err: "", out: "act 12: flagged\nparent settle: conflict\n" });
});

test.each(["open", "done"])("back_relays_the_right_kind_from_%s", async (state) => {
  const { invoke } = await clientHarness();
  let body: unknown;
  const result = await invoke(
    async (request) => {
      if (new URL((request as Request).url).pathname.endsWith("task-show"))
        return answer({ result: { task: { state } } });
      body = await (request as Request).json();
      return answer({ result: { seq: 13, state: "flagged", problems: [] } });
    },
    "t",
    ["task", "back", "k-ch1d00", "fix", "--by", "ada", "--words", "Again", "--reason", "Fix it"],
  );
  expect(body).toMatchObject({
    act: state === "done" ? "reopen" : "send-back",
    payload: { task: "k-ch1d00", target: "fix", reason: "Fix it" },
  });
  expect(result).toEqual({ code: 0, err: "", out: "act 13: flagged\n" });
});
