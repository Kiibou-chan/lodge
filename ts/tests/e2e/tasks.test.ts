import { afterAll, expect, test } from "bun:test";
import { cleanupProjects, type Project, project } from "./project.ts";
import { initialise } from "./support.ts";

afterAll(cleanupProjects);

async function ready(): Promise<Project> {
  const p = await project();
  await initialise(p);
  return p;
}
async function made(p: Project, ...argv: string[]): Promise<string> {
  const r = await p.run("task", "new", ...argv);
  expect([r.code, r.err]).toEqual([0, ""]);
  expect(r.out).toMatch(/^created k-[0-9a-z]{6} · open · /u);
  return r.out.split(" ")[1] ?? "";
}

test("task_new_creates_a_plan_and_a_task_inside_it", async () => {
  const p = await ready();
  const plan = await made(
    p,
    "Build the page",
    "--kind",
    "plan",
    "--text",
    p.draft("t.md", "One form.\n"),
  );
  const r = await p.run("task", "new", "Draw the form", "--parent", plan, "--step", "mock");
  expect(r.out).toMatch(
    /^created k-[0-9a-z]{6} · open · task · nobody · Draw the form · step: mock\n$/u,
  );
  const bad = await p.run("task", "new", "x", "--parent", "k-nosuch");
  expect([bad.code, bad.out, bad.err]).toEqual([2, "", "lodge: no task named k-nosuch\n"]);
});
test("task_show_prints_the_task_its_text_and_its_tasks", async () => {
  const p = await ready();
  const plan = await made(
    p,
    "Build the page",
    "--kind",
    "plan",
    "--text",
    p.draft("t.md", "One form.\n"),
  );
  const child = await made(p, "Draw the form", "--parent", plan);
  const r = await p.run("task", "show", plan);
  expect(r.code).toBe(0);
  expect(r.out).toMatch(
    new RegExp(
      `^${plan} · open · plan · nobody · Build the page\\ncreated by agent at \\S+\\n\\n  One form\\.\\n\\ntasks:\\n  ${child} · open · task · nobody · Draw the form\\n$`,
      "u",
    ),
  );
});
test("task_list_puts_tasks_inside_their_plan", async () => {
  const p = await ready();
  expect((await p.run("task", "list")).out).toBe("no tasks\n");
  const plan = await made(p, "Plan", "--kind", "plan");
  const child = await made(p, "Child", "--parent", plan);
  const lone = await made(p, "Lone");
  expect((await p.run("task", "list")).out).toBe(
    `${plan} · open · plan · nobody · Plan\n  ${child} · open · task · nobody · Child\n${lone} · open · task · nobody · Lone\n`,
  );
});
test("task_assign_names_a_person_or_nobody", async () => {
  const p = await ready();
  const task = await made(p, "Draw");
  const bad = await p.run("task", "assign", task, "bo");
  expect([bad.code, bad.err]).toEqual([2, "lodge: bo is not a person of this project\n"]);
  expect((await p.run("task", "assign", task, "author")).out).toBe(
    `${task} · open · task · author · Draw\n`,
  );
  expect((await p.run("task", "assign", task, "--nobody")).out).toBe(
    `${task} · open · task · nobody · Draw\n`,
  );
});
test("task_step_shows_who_set_it_and_when", async () => {
  const p = await ready();
  const task = await made(p, "Draw");
  expect((await p.run("task", "step", task, "review")).out).toBe(
    `${task} · open · task · nobody · Draw · step: review\n`,
  );
  expect((await p.run("task", "show", task)).out).toMatch(/\nstep: review, set by agent at \S+\n/u);
});
test("task_built_from_sets_and_clears_the_artefact", async () => {
  const p = await ready();
  const task = await made(p, "Draw");
  const page = p.draft("page.html", "<p>Draw</p>\n");
  const id = (await p.run("artefact", "add", task, page)).out.split(" ")[1] ?? "";
  expect((await p.run("task", "built-from", task, id)).code).toBe(0);
  expect((await p.run("task", "show", task)).out).toContain(`\nbuilt from ${id}\n`);
  expect((await p.run("task", "built-from", task, "--none")).code).toBe(0);
  expect((await p.run("task", "show", task)).out).not.toContain("built from");
  const bad = await p.run("task", "built-from", task, "d-000001");
  expect([bad.code, bad.err]).toEqual([
    2,
    "lodge: a task is built from an artefact ID: a- and six characters\n",
  ]);
});
test("task_done_marks_it_and_a_plan_waits_for_its_tasks", async () => {
  const p = await ready();
  const plan = await made(p, "Plan", "--kind", "plan");
  const child = await made(p, "Child", "--parent", plan);
  const waiting = await p.run("task", "done", plan);
  expect([waiting.code, waiting.err]).toEqual([1, `lodge: ${plan} has open children: ${child}\n`]);
  expect((await p.run("task", "done", child)).out).toBe(
    `${child} · done by agent · task · nobody · Child\n`,
  );
  expect((await p.run("task", "show", child)).out).toMatch(/\ndone by agent at \S+\n/u);
});
test("task_reopen_from_an_agent_token_is_refused_in_one_sentence", async () => {
  const p = await ready();
  const task = await made(p, "Draw");
  await p.run("task", "done", task);
  const r = await p.run(
    "task",
    "reopen",
    task,
    p.draft("why.md", "The form is blank.\n"),
    "--where",
    "chat",
  );
  expect([r.code, r.out, r.err]).toEqual([
    2,
    "",
    "lodge: only a person sends a task back; an agent token cannot reopen a task\n",
  ]);
  expect((await p.run("task", "show", task)).out).toContain(" · done by agent · ");
});
