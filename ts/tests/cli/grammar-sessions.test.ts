import { expect, test } from "bun:test";
import { type Command, parse } from "#cli";

const cases: [string[], Command][] = [
  [
    ["session", "start", "k-1", "claude-code"],
    { kind: "session", verb: "start", task: "k-1", agent: "claude-code" },
  ],
  [
    ["session", "steps", "steps.txt"],
    { kind: "session", verb: "steps", session: null, file: "steps.txt" },
  ],
  [
    ["session", "steps", "--session", "r-1", "steps.txt"],
    { kind: "session", verb: "steps", session: "r-1", file: "steps.txt" },
  ],
  [
    ["session", "status", "stopped"],
    { kind: "session", verb: "status", session: null, status: "stopped" },
  ],
  [["session", "heartbeat"], { kind: "session", verb: "heartbeat", session: null }],
  [
    ["session", "usage", "--claude-session", "c-1", "u.json"],
    { kind: "session", verb: "usage", session: null, claudeSession: "c-1", file: "u.json" },
  ],
  [
    ["session", "usage", "--unknown"],
    { kind: "session", verb: "usage", session: null, claudeSession: null, file: null },
  ],
  [["session", "end", "--session", "r-1"], { kind: "session", verb: "end", session: "r-1" }],
  [["session", "show"], { kind: "session", verb: "show", session: null }],
  [["session", "show", "r-1"], { kind: "session", verb: "show", session: "r-1" }],
  [["session", "list"], { kind: "session", verb: "list", task: null }],
  [["session", "list", "--task", "k-1"], { kind: "session", verb: "list", task: "k-1" }],
];
test.each(cases)("session_verbs_parse %p", (argv, command) => {
  expect(parse(argv, "test")).toEqual(command);
});
test("usage_needs_a_file_or_unknown_but_not_both", () => {
  for (const argv of [
    ["session", "usage"],
    ["session", "usage", "--unknown", "u.json"],
  ])
    expect(parse(argv, "test")).toMatchObject({
      code: 2,
      err: expect.stringContaining("lodge session usage: error: name a FILE or give --unknown"),
    });
});
test("session_help_lists_its_verbs_and_says_reports_are_reported", () => {
  const help = parse(["session", "-h"], "test");
  if (help.kind !== "exit") throw new Error("expected help");
  expect(help.out).toContain("usage: lodge session [-h] VERB ...");
  for (const verb of ["start", "steps", "status", "heartbeat", "usage", "end", "show", "list"])
    expect(help.out).toMatch(new RegExp(`^ {4}${verb} `, "mu"));
  const steps = parse(["session", "steps", "-h"], "test");
  if (steps.kind !== "exit") throw new Error("expected help");
  expect(steps.out).toContain("LODGE_SESSION");
});
