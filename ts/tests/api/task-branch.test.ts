import { expect, test } from "bun:test";
import { signed } from "./signed.ts";

async function withPlan() {
  const w = await signed();
  const made = await w.fetch(
    w.request("task-new", { project: "work", title: "Plan", kind: "plan" }),
  );
  const id = (await made.text().then(JSON.parse)).result.id as string;
  return { w, id };
}
test("the_person_renames_a_tasks_branch", async () => {
  const { w, id } = await withPlan();
  const r = await w.call("task-branch", { project: "work", id, branch: "lodge/the-page" });
  expect(r.status).toBe(200);
  expect((await r.text().then(JSON.parse)).result).toMatchObject({ id, branch: "lodge/the-page" });
  const shown = await w.fetch(w.request("task-show", { project: "work", id }));
  expect((await shown.text().then(JSON.parse)).result.task.branch).toBe("lodge/the-page");
  await w.database.close();
});
test.each(["lodge/the-page.lock", "HEAD", "-x", "a..b", "a b", "lodge/", "lodge//x", "a/.b"])(
  "a_branch_name_git_refuses_is_refused %s",
  async (branch) => {
    const { w, id } = await withPlan();
    const r = await w.call("task-branch", { project: "work", id, branch });
    expect(r.status).toBe(400);
    expect((await r.text().then(JSON.parse)).error.kind).toBe("usage");
    await w.database.close();
  },
);
test("an_agent_token_cannot_name_a_branch", async () => {
  const { w, id } = await withPlan();
  const r = await w.fetch(w.request("task-branch", { project: "work", id, branch: "lodge/x" }));
  expect(r.status).toBe(403);
  expect(await r.text().then(JSON.parse)).toEqual({
    error: { kind: "forbidden", message: "only the signed-in person may task-branch" },
  });
  await w.database.close();
});
test("task_branch_answers_no_project_for_a_project_she_is_not_in", async () => {
  const { w, id } = await withPlan();
  const r = await w.call("task-branch", { project: "elsewhere", id, branch: "lodge/x" });
  expect((await r.text().then(JSON.parse)).error.kind).toBe("no-project");
  await w.database.close();
});
test("task_branch_on_an_unknown_task_answers_not_found", async () => {
  const { w } = await withPlan();
  const r = await w.call("task-branch", { project: "work", id: "k-zzzzzz", branch: "lodge/x" });
  expect(r.status).toBe(404);
  expect((await r.text().then(JSON.parse)).error.kind).toBe("not-found");
  await w.database.close();
});
