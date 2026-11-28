import { expect, test } from "bun:test";
import { agent, person, type RunStart } from "#app";
import { rebuild, SqliteRuns } from "#store";
import { events, setup, tasksOf } from "./support.ts";

const STAMP = "2026-10-29T09:30:00+01:00";
const REVIEW = { role: "reviewer", step: "review", entry: 2, tip: "abc1234" };
async function started(change: RunStart) {
  const context = await setup();
  await tasksOf(context.database, context.clock).change("storage", agent(), {
    change: "created",
    id: "k-task00",
    title: "Draw the page",
    text: "",
    kind: "task",
    parent: null,
    assignee: null,
    step: "",
    builtFrom: null,
  });
  const runs = new SqliteRuns(context.database, context.clock);
  const token = {
    id: "t-aaaaaa",
    project: "storage",
    role: null,
    label: "session r-run000",
    issued: STAMP,
    revoked: null,
    session: { id: "r-run000", task: "k-task00" },
    mintedBy: null,
  };
  await runs.start("storage", person("author"), change, { token, hash: "hash" });
  return { ...context, runs };
}
const base: RunStart = {
  change: "started",
  id: "r-run000",
  task: "k-task00",
  agent: "claude-code",
  token: "t-aaaaaa",
};
const lastBody = async (database: Parameters<typeof events>[0]) =>
  JSON.parse(new TextDecoder().decode((await events(database)).at(-1)?.body));

test("a_step_runs_place_survives_a_rebuild_and_its_reports_carry_its_step", async () => {
  const { runs, database } = await started({
    ...base,
    place: REVIEW,
    stamp: { step: "review", entry: 2 },
  });
  await runs.change("storage", agent(), {
    change: "usage",
    id: "r-run000",
    claudeSession: "c-1",
    usage: { m: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } },
  });
  expect(await lastBody(database)).toMatchObject({ change: "usage", step: "review", entry: 2 });
  const before = await runs.runs("storage");
  expect(before[0]).toMatchObject({ place: REVIEW, stamp: { step: "review", entry: 2 } });
  await rebuild(database);
  expect(await runs.runs("storage")).toEqual(before);
});
test("a_plain_runs_reports_carry_its_stamp_or_none", async () => {
  const { runs, database } = await started(base);
  await runs.change("storage", agent(), { change: "status", id: "r-run000", status: "running" });
  expect(await lastBody(database)).toMatchObject({ step: null, entry: null });
  expect((await runs.runs("storage"))[0]).toMatchObject({ place: null, stamp: null });
});
