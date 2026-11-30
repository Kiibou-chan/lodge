import { afterAll, expect, test } from "bun:test";
import { parse } from "#cli";
import { cleanupProjects } from "../e2e/project.ts";
import { answer, clientHarness } from "./client-support.ts";

afterAll(cleanupProjects);

const { invoke } = await clientHarness();
const GO = {
  act: "go",
  waiting: 1,
  settled: 2,
  waitedMinutes: 30,
  flagged: 1,
  confirmed: 3,
  reversed: 0,
  minutesToConfirm: 12,
};
test("held_counts_parses_as_its_own_group", () => {
  expect(parse(["held", "counts"], "test")).toEqual({ kind: "held", verb: "counts" });
});
test("held_counts_prints_a_line_per_kind_of_act", async () => {
  const sent: string[] = [];
  const r = await invoke(
    async (request) => {
      sent.push(new URL((request as Request).url).pathname);
      return answer({ result: [GO] });
    },
    "t",
    ["held", "counts"],
  );
  expect(sent).toEqual(["/api/v1/held-counts"]);
  expect(r).toEqual({
    code: 0,
    err: "",
    out: "go · held: 1 waiting, 2 settled after 30 minutes in all · flagged: 1 unconfirmed, 3 confirmed after 12 minutes in all, 0 reversed\n",
  });
});
test("held_counts_says_when_no_act_was_relayed", async () => {
  const r = await invoke(async () => answer({ result: [] }), "t", ["held", "counts"]);
  expect(r.out).toBe("no act has been relayed\n");
});
