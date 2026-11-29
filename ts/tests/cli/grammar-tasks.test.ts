import { expect, test } from "bun:test";
import { type Command, parse } from "#cli";

const cases: [string[], Command][] = [
  [
    ["task", "new", "Draw the page"],
    {
      kind: "task",
      verb: "new",
      title: "Draw the page",
      taskKind: "task",
      parent: null,
      assignee: null,
      step: "",
      builtFrom: null,
      file: null,
    },
  ],
  [
    [
      "task",
      "new",
      "Build",
      "--kind",
      "plan",
      "--assignee",
      "ada",
      "--step",
      "mock",
      "--built-from",
      "a-000001",
      "--text",
      "t.md",
    ],
    {
      kind: "task",
      verb: "new",
      title: "Build",
      taskKind: "plan",
      parent: null,
      assignee: "ada",
      step: "mock",
      builtFrom: "a-000001",
      file: "t.md",
    },
  ],
  [["task", "new", "x", "--parent", "k-1"], expect.objectContaining({ parent: "k-1" })],
  [["task", "show", "k-1"], { kind: "task", verb: "show", id: "k-1" }],
  [["task", "list"], { kind: "task", verb: "list" }],
  [["task", "assign", "k-1", "ada"], { kind: "task", verb: "assign", id: "k-1", assignee: "ada" }],
  [
    ["task", "assign", "k-1", "--nobody"],
    { kind: "task", verb: "assign", id: "k-1", assignee: null },
  ],
  [["task", "step", "k-1", "review"], { kind: "task", verb: "step", id: "k-1", step: "review" }],
  [
    ["task", "built-from", "k-1", "a-000001"],
    { kind: "task", verb: "built-from", id: "k-1", builtFrom: "a-000001" },
  ],
  [
    ["task", "built-from", "k-1", "--none"],
    { kind: "task", verb: "built-from", id: "k-1", builtFrom: null },
  ],
  [["task", "done", "k-1"], { kind: "task", verb: "done", id: "k-1" }],
  [
    ["task", "reopen", "k-1", "why.md", "--where", "review", "--when", "2026-10-29 10:00"],
    {
      kind: "task",
      verb: "reopen",
      id: "k-1",
      file: "why.md",
      where: "review",
      when: "2026-10-29 10:00",
    },
  ],
];
test.each(cases)("task_verbs_parse %p", (argv, command) => {
  expect(parse(argv, "test")).toEqual(command);
});
test("the_task_group_answers_help_and_names_its_verbs", () => {
  const help = parse(["task", "--help"], "test");
  expect(help).toMatchObject({ kind: "exit", code: 0, err: "" });
  const out = help.kind === "exit" ? help.out : "";
  expect(out.startsWith("usage: lodge task [-h] VERB ...\n")).toBe(true);
  for (const verb of [
    "go",
    "back",
    "usage",
    "flags",
    "check",
    "new",
    "show",
    "list",
    "assign",
    "step",
    "built-from",
    "done",
    "reopen",
  ])
    expect(out).toContain(`\n    ${verb} `);
  expect(parse(["task", "new", "-h"], "test")).toMatchObject({
    code: 0,
    out: expect.stringMatching(/^usage: lodge task new \[-h\]/u),
  });
});
test.each([
  [["task"], "lodge task: error: the following arguments are required: VERB"],
  [
    ["task", "nosuch"],
    "lodge task: error: argument VERB: invalid choice: 'nosuch' (choose from go, back, usage, flags, check, new, show, list, assign, step, built-from, done, reopen)",
  ],
  [
    ["task", "constructor"],
    "lodge task: error: argument VERB: invalid choice: 'constructor' (choose from go, back, usage, flags, check, new, show, list, assign, step, built-from, done, reopen)",
  ],
  [["task", "show"], "lodge task show: error: the following arguments are required: TASK"],
  [
    ["task", "new", "x", "--kind", "epic"],
    "lodge task new: error: argument --kind: invalid choice: 'epic' (choose from plan, task)",
  ],
  [["task", "assign", "k-1"], "lodge task assign: error: name a PERSON or give --nobody"],
  [
    ["task", "assign", "k-1", "ada", "--nobody"],
    "lodge task assign: error: name a PERSON or give --nobody",
  ],
  [["task", "built-from", "k-1"], "lodge task built-from: error: name an ARTEFACT or give --none"],
  [["task", "list", "extra"], "lodge: error: unrecognized arguments: extra"],
] as const)("task_usage_errors_exit_2 %p", (argv, message) => {
  const result = parse([...argv], "test");
  expect(result).toMatchObject({ kind: "exit", code: 2, out: "" });
  expect(result.kind === "exit" && result.err.trimEnd().split("\n").at(-1)).toBe(message);
});
test("a_name_off_the_object_prototype_is_an_invalid_command", () => {
  for (const name of ["constructor", "toString", "__proto__"]) {
    const result = parse([name, "x"], "test");
    expect(result).toMatchObject({ kind: "exit", code: 2, out: "" });
    expect(result.kind === "exit" && result.err).toContain(
      `lodge: error: argument COMMAND: invalid choice: '${name}' (choose from `,
    );
  }
});
