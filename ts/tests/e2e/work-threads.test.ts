import { expect, test } from "bun:test";
import { project } from "./project.ts";
import { seed } from "./support.ts";

test.each([
  ["k-aaaaaa", "task"],
  ["a-bbbbbb", "artefact"],
])("ask_about_an_unknown_work_item_exits_2 %s", async (ref, kind) => {
  const p = await project();
  await seed(p);
  const r = await p.run(
    "ask",
    ref,
    "--kind",
    "question",
    "--by",
    "coordinator",
    p.draft("ask.txt", "Which?"),
  );
  expect([r.code, r.out, r.err]).toEqual([2, "", `lodge: no ${kind} named ${ref}\n`]);
  expect((await p.run("threads")).out).toBe("no open threads\n");
});
