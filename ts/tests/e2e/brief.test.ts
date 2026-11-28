import { afterAll, expect, test } from "bun:test";
import { cleanupProjects, project } from "./project.ts";
import { document, firstDecision, initialise } from "./support.ts";

afterAll(cleanupProjects);

test("brief_prints_the_tasks_brief_with_its_decision_and_thread", async () => {
  const p = await project();
  await initialise(p);
  const task = (await p.run("task", "new", "Draw the form", "--step", "sketch")).out.split(" ")[1];
  const added = await p.run(
    "add",
    p.draft(
      "decision.md",
      document(
        [
          "kind: decision",
          'title: "Draw the form by hand"',
          "scope: process",
          "decided_by: coordinator",
          `work_item: ${task}`,
        ],
        "The form is drawn by hand.",
      ),
    ),
  );
  expect(added.code, added.err + added.out).toBe(0);
  const decision = firstDecision(added.out);
  const asked = await p.run(
    "ask",
    task ?? "",
    "--kind",
    "question",
    "--by",
    "coordinator",
    p.draft("ask.txt", "Which pen?"),
  );
  expect(asked.code, asked.err).toBe(0);
  const r = await p.run("brief", task ?? "");
  expect([r.code, r.err]).toEqual([0, ""]);
  expect(r.out.startsWith(`# Brief for task ${task}\n`)).toBe(true);
  expect(r.out).toContain(
    `\n## Task\n${task} · open · task\ntitle | Draw the form\nassigned to nobody\nstep | sketch\ntext: none\n`,
  );
  expect(r.out).toContain(
    `\n## Decisions with this task as their work item\n${decision} · process · `,
  );
  expect(r.out).toContain("  title | Draw the form by hand\n");
  expect(r.out).toContain("    | Which pen?\n");
  expect(r.out.endsWith("lodge checked none of it\nnone\n")).toBe(true);
});
test("brief_of_an_unknown_task_exits_2", async () => {
  const p = await project();
  await initialise(p);
  const r = await p.run("brief", "k-zzzzzz");
  expect([r.code, r.out, r.err]).toEqual([2, "", "lodge: no task named k-zzzzzz\n"]);
});
