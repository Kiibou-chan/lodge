import { expect, test } from "bun:test";
import type { Run } from "#app";
import { REASON_LIMIT } from "#core";
import { click, type Node, page } from "./page-dom.ts";
import { result, runnerWorld } from "./runner-world.ts";

test("page_reads_a_brief_launches_with_what_was_read_lists_the_session_and_stops_it", async () => {
  const w = await runnerWorld();
  await w.connect();
  const { byId, sent } = await page(w);
  const { seen } = await result<{ seen: number }>(
    w.call("launch-read", { project: "work", task: w.task }),
  );
  expect(byId("launch").hidden).toBe(true);
  byId("launch-project").value = "work";
  byId("launch-task").value = w.task;
  byId("launch-agent").value = "claude-code";
  await byId("launch-form").fire("submit");
  expect(byId("status").textContent).toBe("");
  expect(byId("launch-brief").textContent).toContain(`${w.task} · open · task`);
  expect(byId("launch").hidden).toBe(false);
  await byId("launch").fire("click");
  const read = sent.find(([op]) => op === "launch-read");
  const launch = sent.find(([op]) => op === "session-launch");
  expect(read?.[1]).toEqual({ project: "work", task: w.task });
  expect(launch?.[1]).toEqual({
    project: "work",
    task: w.task,
    agent: "claude-code",
    subject: null,
    seen,
  });
  const session = w.received.find((m) => m.type === "start");
  if (session?.type !== "start") throw new Error("no start sent");
  expect(byId("status").textContent).toBe(`Session ${session.session} started on m-3m8qk2.`);
  expect(byId("launch").hidden).toBe(true);
  const sessions = byId("sessions");
  expect(sessions.lines()).toContain(
    `work: ${session.session}, claude-code on ${w.task}, machine m-3m8qk2, started by person, depth 0`,
  );
  await click(sessions, "Stop");
  expect(w.received.at(-1)).toEqual({ type: "stop", session: session.session });
  expect(sessions.lines()).toContain("Ended");
  expect(sessions.lines()).not.toContain("Stop");
  await w.database.close();
});
test("page_shows_an_ended_session_s_reason_cleaned_and_as_the_agent_s_words", async () => {
  const w = await runnerWorld();
  await w.connect();
  const { session } = await result<{ session: string }>(w.launch());
  await result(w.call("session-stop", { project: "work", session }));
  const runs = w.options.runs.runs.bind(w.options.runs);
  w.options.runs.runs = async (project) =>
    (await runs(project)).map(
      (run): Run =>
        ({
          ...run,
          endReason: {
            by: "agent",
            text: `Out of\u0007 credit\nretry ${"x".repeat(REASON_LIMIT + 100)}`,
          },
        }) as Run,
    );
  const { byId } = await page(w);
  const reason = byId("sessions")
    .lines()
    .find((line) => line.startsWith("Why it ended, in the agent's own words: "));
  const words = `Out of credit retry ${"x".repeat(REASON_LIMIT + 100)}`.slice(0, REASON_LIMIT);
  expect(reason).toBe(`Why it ended, in the agent's own words: "${words}"`);
  await w.database.close();
});
test("page_launches_a_start_that_waited_for_a_runner_and_dismisses_another", async () => {
  const w = await runnerWorld();
  await result(w.launch());
  await result(w.launch("codex"));
  await w.connect({ "claude-code": "default", codex: "read-only" });
  const { byId, sent } = await page(w);
  const waiting = byId("waiting");
  const [first, second] = waiting.children;
  if (!first || !second) throw new Error(`two start items expected: ${waiting.lines()}`);
  await click(first, "Read the brief");
  expect(first.lines().join("\n")).toContain(`${w.task} · open · task`);
  await click(first, "Launch");
  expect(byId("status").textContent).toMatch(/^Session r-\w+ started on m-3m8qk2\.$/u);
  expect(sent.find(([op]) => op === "start-accept")?.[1]).toMatchObject({
    project: "work",
    seen: expect.any(Number),
  });
  await click(byId("waiting").children[0] as Node, "Dismiss");
  expect(
    byId("waiting")
      .lines()
      .filter((line) => line.includes(": start: ")),
  ).toEqual([]);
  expect(await w.options.startItems.open("work")).toHaveLength(0);
  await w.database.close();
});
test("page_shows_a_replaced_link_and_the_sessions_an_online_runner_holds", async () => {
  const w = await runnerWorld();
  const issued = await result<{ code: string }>(w.call("machine-code", { label: "desk" }));
  const registered = await w.fetch(w.request("machine-register", { code: issued.code }, null));
  const { machine } = await result<{ machine: { id: string } }>(registered);
  await w.connect(undefined, machine.id);
  await w.accounts.noteLinkReplaced(machine.id);
  await result(w.launch());
  const { byId } = await page(w);
  const lines = byId("machines").lines();
  expect(lines).toContain(`desk (${machine.id})`);
  expect(lines).toContain("A second link replaced a live one at: 2026-10-29T09:30:00+01:00");
  expect(lines).toContain("Online; sessions its runner holds: 1");
  await w.database.close();
});
test("page_holds_and_frees_the_starts_sessions_ask_for", async () => {
  const w = await runnerWorld();
  const { byId } = await page(w);
  const sessions = byId("sessions");
  expect(sessions.lines()).toContain("work: sessions start sessions at once");
  await click(sessions, "Hold them for me");
  expect(await w.runners.starts.get("work")).toBe("held");
  expect(byId("sessions").lines()).toContain("work: sessions' starts wait for me");
  await click(byId("sessions"), "Let them start at once");
  expect(await w.runners.starts.get("work")).toBe("at-once");
  await w.database.close();
});
