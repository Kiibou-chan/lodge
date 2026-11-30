import { expect, test } from "bun:test";
import { type Command, parse } from "#cli";

const cases: [string[], Command][] = [
  [
    ["artefact", "add", "k-000001", "page.html"],
    {
      kind: "artefact",
      verb: "add",
      task: "k-000001",
      file: "page.html",
      name: null,
      artefactKind: null,
      mediaType: null,
    },
  ],
  [
    [
      "artefact",
      "add",
      "k-000001",
      "out/p.html",
      "--name",
      "page.html",
      "--kind",
      "mock",
      "--type",
      "text/html",
    ],
    {
      kind: "artefact",
      verb: "add",
      task: "k-000001",
      file: "out/p.html",
      name: "page.html",
      artefactKind: "mock",
      mediaType: "text/html",
    },
  ],
  [["artefact", "list"], { kind: "artefact", verb: "list", task: null }],
  [["artefact", "list", "k-000001"], { kind: "artefact", verb: "list", task: "k-000001" }],
  [["artefact", "show", "a-000001"], { kind: "artefact", verb: "show", id: "a-000001" }],
  [
    ["artefact", "get", "a-000001"],
    { kind: "artefact", verb: "get", id: "a-000001", version: null, out: null },
  ],
  [
    ["artefact", "get", "a-000001", "--version", "2", "--out", "p.html"],
    { kind: "artefact", verb: "get", id: "a-000001", version: 2, out: "p.html" },
  ],
];
test.each(cases)("artefact_commands_parse %p", (argv, command) => {
  expect(parse(argv, "test")).toEqual(command);
});
test.each([
  [
    ["artefact", "add", "k-000001", "p.html", "--kind", "page"],
    "usage: lodge artefact add [-h] [--name NAME] [--kind KIND] [--type TYPE] TASK FILE\nlodge artefact add: error: argument --kind: invalid choice: 'page' (choose from mock, report, review, brief, plan, other)\n",
  ],
  [
    ["artefact", "get", "a-000001", "--version", "0"],
    "usage: lodge artefact get [-h] [--version N] [--out FILE] ARTEFACT\nlodge artefact get: error: --version takes a whole number from 1\n",
  ],
  [
    ["artefact", "get", "a-000001", "--version", "two"],
    "usage: lodge artefact get [-h] [--version N] [--out FILE] ARTEFACT\nlodge artefact get: error: --version takes a whole number from 1\n",
  ],
  [
    ["artefact", "fetch"],
    "usage: lodge artefact [-h] VERB ...\nlodge artefact: error: argument VERB: invalid choice: 'fetch' (choose from add, list, show, get)\n",
  ],
])("artefact_usage_errors_exit_2 %p", (argv, err) => {
  expect(parse(argv, "test")).toEqual({ kind: "exit", code: 2, out: "", err });
});
test("artefact_help_lists_its_verbs", () => {
  const help = parse(["artefact", "-h"], "test");
  expect(help).toMatchObject({ kind: "exit", code: 0 });
  if (help.kind !== "exit") throw new Error("expected help");
  for (const verb of ["add", "list", "show", "get"])
    expect(help.out.split("\n").some((l) => l.trim().startsWith(`${verb} `))).toBe(true);
});
test("artefact_get_help_names_its_two_refusals", () => {
  const help = parse(["artefact", "get", "-h"], "test");
  if (help.kind !== "exit") throw new Error("expected help");
  expect(help.out).toContain(
    "--out FILE            a new file to write; an existing one is refused",
  );
  expect(help.out).toContain("standard output, which is refused when it is a terminal");
});
