import { expect, test } from "bun:test";
import { parse } from "#cli";

test("workflow_commands_parse_the_document_map_and_start_query", () => {
  expect(
    parse(
      [
        "workflow",
        "adopt",
        "--map",
        "old=draft",
        "--map",
        "review=check",
        "--by",
        "ada",
        "--words",
        "Use it.",
      ],
      "test",
    ),
  ).toMatchObject({
    kind: "workflow",
    verb: "adopt",
    map: ["old=draft", "review=check"],
    by: "ada",
  });
  expect(
    parse(
      ["workflow", "may-start", "k-000001", "builder", "--as", "planner", "--depth", "2"],
      "test",
    ),
  ).toMatchObject({ kind: "workflow", verb: "may-start", depth: 2 });
});
