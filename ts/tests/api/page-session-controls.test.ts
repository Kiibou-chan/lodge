import { expect, test } from "bun:test";
import type { Run } from "#app";
import type { Start } from "#core";
import { click, type Node, page } from "./page-dom.ts";
import { result, runnerWorld } from "./runner-world.ts";

type Started = { kind: "started"; session: string };

// Her launched session, its token, and its child, which it started at once and flagged to her.
async function withChild() {
  const w = await runnerWorld();
  await w.connect();
  const { session } = await result<Started>(w.launch());
  const token = w.received.find((m): m is Start => m.type === "start")?.token ?? "";
  const asSession = (operation: string, body: Record<string, unknown>) =>
    w.fetch(w.request(operation, { project: "work", ...body }, token));
  const child = await result<Started>(
    asSession("session-launch", { task: w.task, agent: "claude-code" }),
  );
  return { w, session, child: child.session, asSession };
}
const entryWith = (list: Node, label: string) =>
  list.children.find((child) => child.find(label) !== undefined);

test("page_stop_on_a_started_item_stops_the_session_and_leaves_no_item_and_no_error", async () => {
  const { w, child } = await withChild();
  const { byId, sent } = await page(w);
  const entry = entryWith(byId("waiting"), "Confirm");
  if (!entry) throw new Error(`no started item: ${byId("waiting").lines()}`);
  await click(entry, "Stop");
  expect(w.received.at(-1)).toEqual({ type: "stop", session: child });
  expect(sent.filter(([op]) => op === "start-confirm")).toEqual([]);
  expect(byId("status").textContent).toBe("");
  expect(entryWith(byId("waiting"), "Confirm")).toBeUndefined();
  await w.database.close();
});
test("page_stop_on_a_session_that_ended_itself_says_so", async () => {
  const { w, session, asSession } = await withChild();
  const { byId } = await page(w);
  const line = byId("sessions").children.find((c) => c.textContent.startsWith(`work: ${session},`));
  if (!line) throw new Error(`no line for ${session}: ${byId("sessions").lines()}`);
  expect((await asSession("session-end", { session, claudeSession: null })).status).toBe(200);
  await click(line, "Stop");
  expect(byId("status").textContent).toBe(`Session ${session} had already ended.`);
  await w.database.close();
});
test("page_reads_a_start_s_brief_once_however_often_it_is_read", async () => {
  const w = await runnerWorld();
  await result(w.launch());
  await w.connect();
  const { byId } = await page(w);
  const entry = entryWith(byId("waiting"), "Read the brief");
  if (!entry) throw new Error(`no start item: ${byId("waiting").lines()}`);
  await click(entry, "Read the brief");
  await click(entry, "Read the brief");
  expect(entry.lines().filter((line) => line === "Launch")).toHaveLength(1);
  expect(entry.lines().filter((line) => line.includes(`${w.task} · open · task`))).toHaveLength(1);
  await w.database.close();
});
test.each(["launch-project", "launch-task", "launch-agent"])(
  "page_hides_launch_when_%s_changes_after_the_brief_was_read",
  async (field) => {
    const w = await runnerWorld();
    await w.connect();
    const { byId } = await page(w);
    byId("launch-project").value = "work";
    byId("launch-task").value = w.task;
    byId("launch-agent").value = "claude-code";
    await byId("launch-form").fire("submit");
    expect(byId("launch").hidden).toBe(false);
    byId(field).value = field === "launch-agent" ? "codex" : "changed";
    await byId(field).fire("change");
    expect(byId("launch").hidden).toBe(true);
    expect(byId("launch-brief").textContent).toBe("");
    await w.database.close();
  },
);
test("page_shows_a_project_whose_sessions_cannot_be_read_and_reads_the_rest", async () => {
  const w = await runnerWorld();
  await w.projects.create("elsewhere", "bea");
  const { byId } = await page(w);
  expect(byId("sessions").lines()).toEqual(
    expect.arrayContaining([
      "elsewhere: the sessions could not be read: ada is not a member of project elsewhere",
      "work: sessions start sessions at once",
    ]),
  );
  expect(byId("tokens").lines().length).toBeGreaterThan(0);
  await w.database.close();
});
test("page_shows_a_runner_s_end_code_as_lodge_s_and_an_agent_s_text_as_the_agent_s", async () => {
  const w = await runnerWorld();
  await w.connect();
  const first = await result<Started>(w.launch());
  await result(w.call("session-stop", { project: "work", session: first.session }));
  const second = await result<Started>(w.launch());
  await result(w.call("session-stop", { project: "work", session: second.session }));
  const runs = w.options.runs.runs.bind(w.options.runs);
  w.options.runs.runs = async (project) =>
    (await runs(project)).map(
      (run): Run =>
        ({
          ...run,
          endReason:
            run.id === first.session
              ? { by: "runner", code: "no-thread" }
              : { by: "agent", text: "Out of credit" },
        }) as Run,
    );
  const { byId } = await page(w);
  const lines = byId("sessions").lines();
  expect(lines).toContain("Why it ended, in lodge's words: Codex printed no thread ID");
  expect(lines).toContain('Why it ended, in the agent\'s own words: "Out of credit"');
  await w.database.close();
});
test("page_shows_markup_in_a_brief_as_text", async () => {
  const w = await runnerWorld();
  const title = "<img src=x onerror=alert(1)>";
  const { id } = await result<{ id: string }>(
    w.call("task-new", { project: "work", title, assignee: "ada" }),
  );
  const { byId } = await page(w);
  byId("launch-project").value = "work";
  byId("launch-task").value = id;
  await byId("launch-form").fire("submit");
  expect(byId("launch-brief").textContent).toContain(title);
  await w.database.close();
});
