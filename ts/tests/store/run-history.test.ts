import { expect, test } from "bun:test";
import { type AgentToken, person, type Runs } from "#app";
import { encodeUtf8 } from "#core";
import { rebuild, SqliteRuns } from "#store";
import { MemoryRuns } from "../app/run-fakes.ts";
import { setup, tasksOf } from "./support.ts";

const at = "2026-10-29T09:30:00+01:00";
async function seed(runs: Runs, project: string) {
  for (const [id, task] of [
    ["r-000001", "k-000001"],
    ["r-000002", "k-000002"],
  ]) {
    const token: AgentToken = {
      id: `t-${id}`,
      project,
      role: null,
      label: "Run",
      issued: at,
      revoked: null,
      mintedBy: null,
      session: { id: id ?? "", task: task ?? "" },
    };
    await runs.start(
      project,
      person("ada"),
      {
        change: "started",
        id: id ?? "",
        task: task ?? "",
        token: token.id,
        agent: "builder",
        stamp: { step: "build", entry: 1 },
      },
      { token, hash: token.id },
    );
  }
  await runs.change(project, person("ada"), {
    change: "usage",
    id: "r-000001",
    claudeSession: "c1",
    usage: "unknown",
  });
  await runs.change(project, person("ada"), {
    change: "status",
    id: "r-000001",
    status: "stopped",
  });
  await runs.change(project, person("ada"), { change: "ended", id: "r-000001" });
}
async function contract(runs: Runs, project: string) {
  await seed(runs, project);
  const rows = await runs.history(project, "k-000001");
  expect(rows.map((r) => r.change)).toEqual(["started", "usage", "status", "ended"]);
  expect(rows.every((r) => r.run === "r-000001")).toBe(true);
  expect(rows.map((r) => r.seq)).toEqual(rows.map((r) => r.seq).sort((a, b) => a - b));
  expect(rows[1]).toMatchObject({ step: "build", entry: 1, claudeSession: "c1", usage: "unknown" });
  expect(rows[2]).toMatchObject({ step: "build", entry: 1, usage: null });
  expect(rows.every((r) => typeof r.at === "string")).toBe(true);
  expect(await runs.history(project, "k-absent")).toEqual([]);
}
test("the_fake_answers_the_run_history_contract", async () => {
  await contract(new MemoryRuns(), "work");
});
test("sqlite_answers_the_history_contract_and_legacy_events_survive_rebuild", async () => {
  const w = await setup("work", "ada");
  const tasks = tasksOf(w.database, w.clock);
  for (const id of ["k-000001", "k-000002"])
    await tasks.change("work", person("ada"), {
      change: "created",
      id,
      title: "Build",
      text: "",
      kind: "task",
      parent: null,
      assignee: null,
      step: "",
      builtFrom: null,
    });
  const runs = new SqliteRuns(w.database, w.clock);
  await contract(runs, "work");
  await w.database.db
    .insertInto("events")
    .values({
      project: "work",
      at,
      actor: "ada",
      kind: "run-reported",
      path: null,
      message: null,
      body: encodeUtf8(
        JSON.stringify({
          change: "usage",
          id: "r-000002",
          claudeSession: "legacy",
          usage: "unknown",
        }),
      ),
    })
    .execute();
  const before = await runs.history("work", "k-000002");
  expect(before[1]).toMatchObject({ step: null, entry: null, usage: "unknown" });
  const head = await w.database.db.selectFrom("heads").selectAll().execute();
  await runs.history("work", "k-000001");
  expect(await w.database.db.selectFrom("heads").selectAll().execute()).toEqual(head);
  await rebuild(w.database);
  expect(await runs.history("work", "k-000002")).toEqual(before);
});
