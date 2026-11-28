import { afterAll, expect, test } from "bun:test";
import { cleanupProjects, project } from "./project.ts";
import { seed } from "./support.ts";

afterAll(cleanupProjects);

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
test("ask_reply_close_about_a_real_task", async () => {
  const p = await project();
  await seed(p);
  await p.task("k-000001", "Draw the form");
  const opened = await p.run(
    "ask",
    "k-000001",
    "--kind",
    "question",
    "--by",
    "coordinator",
    p.draft("ask.txt", "Which field first?"),
  );
  expect([opened.code, opened.err]).toEqual([0, ""]);
  const q = opened.out.trim().split(" ").at(-1) ?? "";
  expect(q).toMatch(/^q-/u);
  const listed = (await p.run("threads")).out;
  expect(listed).toContain(q);
  expect(listed).toContain("Draw the form");
  expect((await p.run("reply", q, "--by", "reviewer", p.draft("r.txt", "The name."))).code).toBe(0);
  const shown = (await p.run("thread", q)).out;
  expect(shown).toContain("Which field first?");
  expect(shown).toContain("The name.");
  expect((await p.run("close", q, "--by", "coordinator")).code).toBe(0);
  expect((await p.run("threads")).out).toBe("no open threads\n");
  expect(await p.paths()).not.toContain(`lodge/threads/${q}.md`);
});
test.each([
  ["k-000009", "work"],
  ["k-000002", "other"],
])("ask_about_a_task_not_in_this_project_exits_2 %s", async (ref, owner) => {
  const p = await project();
  await seed(p);
  await p.task("k-000001", "Draw the form");
  await p.task("k-000002", "Elsewhere", owner);
  const r = await p.run(
    "ask",
    ref,
    "--kind",
    "question",
    "--by",
    "coordinator",
    p.draft("ask.txt", "Which?"),
  );
  expect([r.code, r.out, r.err]).toEqual([2, "", `lodge: no task named ${ref}\n`]);
});
