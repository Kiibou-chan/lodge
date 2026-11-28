import { expect, test } from "bun:test";
import { parse } from "#cli";

test("waiting_all_parses_to_its_own_command", () => {
  expect(parse(["waiting", "--all"], "test")).toEqual({ kind: "waiting-all" });
  expect(parse(["waiting"], "test")).toEqual({ kind: "waiting" });
});
test("waiting_help_names_the_flag", () => {
  expect(parse(["waiting", "-h"], "test")).toMatchObject({
    code: 0,
    out: "usage: lodge waiting [-h] [--all]\n\nlist what waits: for an agent, then for the author\n\noptions:\n  -h, --help  show this help message and exit\n  --all       the list across projects, shown only on the server's page\n",
  });
});
