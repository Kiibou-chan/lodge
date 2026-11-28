import { afterAll, expect, test } from "bun:test";
import { cleanupProjects, type Project, project } from "./project.ts";
import { initialise } from "./support.ts";

afterAll(cleanupProjects);

async function ready(): Promise<{ p: Project; task: string }> {
  const p = await project();
  await initialise(p);
  const r = await p.run("task", "new", "Draw the form", "--kind", "plan");
  return { p, task: r.out.split(" ")[1] ?? "" };
}

test("a_project_token_starts_a_session_and_its_session_token_may_not", async () => {
  const { p, task } = await ready();
  const r = await p.run("session", "start", task, "claude-code");
  expect([r.code, r.err]).toEqual([0, ""]);
  const [first, token, note] = r.out.split("\n");
  const id = first?.split(" ")[1] ?? "";
  expect(first).toBe(`started ${id} · live · claude-code on ${task}`);
  expect(token).toMatch(/^lodge_/u);
  expect(note).toContain(`LODGE_SESSION to ${id}`);
  const env = { LODGE_TOKEN: token ?? "", LODGE_SESSION: id };
  expect((await p.runWith(env, "session", "heartbeat")).code).toBe(0);
  const nested = await p.runWith(env, "session", "start", task, "codex");
  expect([nested.code, nested.out, nested.err]).toEqual([
    2,
    "",
    "lodge: a session token may not start a session\n",
  ]);
});
test("a_session_reports_through_lodge_session_and_ends", async () => {
  const { p, task } = await ready();
  const s = await p.startSession(task, "claude-code");
  const env = { LODGE_TOKEN: s.token, LODGE_SESSION: s.id };
  const steps = p.draft("steps.txt", "done Draw the form\nopen Wire the button\n");
  expect((await p.runWith(env, "session", "steps", steps)).out).toBe(
    `${s.id} · live · claude-code on ${task} · reported status: none\n`,
  );
  expect((await p.runWith(env, "session", "status", "stopped")).out).toBe(
    `${s.id} · live · claude-code on ${task} · reported status: stopped\n`,
  );
  expect((await p.runWith(env, "session", "heartbeat")).code).toBe(0);
  const usage = p.draft(
    "usage.json",
    JSON.stringify({ "claude-x": { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } }),
  );
  expect((await p.runWith(env, "session", "usage", "--claude-session", "c-1", usage)).code).toBe(0);
  const child = await p.runWith(env, "task", "new", "Child", "--parent", task);
  expect([child.code, child.err]).toEqual([0, ""]);
  const stray = await p.runWith(env, "task", "new", "Stray");
  expect([stray.code, stray.err]).toEqual([
    2,
    `lodge: a session token writes only to its task ${task} and the tasks under it\n`,
  ]);
  const shown = await p.run("session", "show", s.id);
  expect(shown.out).toContain(
    "reported steps:\n  done · Draw the form\n  open · Wire the button\n",
  );
  expect(shown.out).toContain("c-1 at ");
  expect((await p.runWith(env, "session", "end")).out).toBe(
    `${s.id} · ended · claude-code on ${task} · reported status: stopped\n`,
  );
  const after = await p.runWith(env, "session", "status", "again");
  expect(after.code).not.toBe(0);
  expect((await p.run("session", "list", "--task", task)).out).toBe(
    `${s.id} · ended · claude-code on ${task} · reported status: stopped\n`,
  );
});
