import { expect, test } from "bun:test";
import { handler } from "#api";
import { SqliteClaims, SqlitePositions, SqliteSettings, SqliteWorkflows } from "#store";
import { world } from "./world.ts";

async function seeded() {
  const w = await world();
  const options = {
    ...w.options,
    workflow: {
      workflows: new SqliteWorkflows(w.database, w.clock),
      positions: new SqlitePositions(w.database, w.clock),
      settings: new SqliteSettings(w.database, w.clock),
      claims: new SqliteClaims(w.database, w.clock),
    },
  };
  const fetch = handler(options);
  const created = await fetch(w.request("task-new", { project: "work", title: "Build" }));
  const id = (await created.text().then(JSON.parse)).result.id as string;
  const started = await fetch(
    w.request("session-start", { project: "work", task: id, agent: "builder" }),
  );
  const run = (await started.text().then(JSON.parse)).result.session.id as string;
  await fetch(
    w.request("session-usage", {
      project: "work",
      session: run,
      claudeSession: "c1",
      usage: "unknown",
    }),
  );
  await w.clock.sleep(31 * 60);
  return { ...w, fetch, id, run };
}
test("usage_and_flags_read_through_the_api_without_writing", async () => {
  const w = await seeded();
  try {
    const before = await w.database.db.selectFrom("events").selectAll().execute();
    const head = await w.database.db.selectFrom("heads").selectAll().execute();
    const usage = await w.fetch(w.request("task-usage", { project: "work", id: w.id }));
    expect(usage.status).toBe(200);
    expect((await usage.text().then(JSON.parse)).result).toMatchObject([
      { step: "", entry: 0, unstamped: 1 },
    ]);
    const one = await w.fetch(w.request("task-flags", { project: "work", id: w.id }));
    expect(one.status).toBe(200);
    expect((await one.text().then(JSON.parse)).result).toEqual([
      { task: w.id, flags: [{ kind: "silent", run: w.run, since: "2026-10-29T09:30:00+01:00" }] },
    ]);
    const all = await w.fetch(w.request("task-flags", { project: "work" }));
    expect(all.status).toBe(200);
    expect((await all.text().then(JSON.parse)).result).toHaveLength(1);
    expect(await w.database.db.selectFrom("events").selectAll().execute()).toEqual(before);
    expect(await w.database.db.selectFrom("heads").selectAll().execute()).toEqual(head);
  } finally {
    await w.database.close();
  }
});
test("usage_reads_keep_membership_and_argument_checks", async () => {
  const w = await seeded();
  try {
    for (const operation of ["task-usage", "task-flags"]) {
      expect((await w.fetch(w.request(operation, { project: "elsewhere", id: w.id }))).status).toBe(
        403,
      );
      expect(
        (await w.fetch(w.request(operation, { project: "work", id: "k-absent" }))).status,
      ).toBe(404);
      expect((await w.fetch(w.request(operation, { project: "work", id: 3 }))).status).toBe(400);
      expect(
        (await w.fetch(w.request(operation, { project: "work", id: w.id, extra: true }))).status,
      ).toBe(400);
      expect(
        (await w.fetch(w.request(operation, { project: "work", id: w.id }, null))).status,
      ).toBe(401);
    }
  } finally {
    await w.database.close();
  }
});
