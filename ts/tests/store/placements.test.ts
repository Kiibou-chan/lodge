import { expect, test } from "bun:test";
import { type AgentToken, agent, NotFound, PublishOutcome, person } from "#app";
import {
  type LodgeDatabase,
  rebuild,
  SqlitePlacements,
  SqliteRuns,
  SqliteStartsSettings,
} from "#store";
import type { FixedClock } from "../app/fakes.ts";
import { placed, placementContract } from "../app/placement-contract.ts";
import { events, setup, tasksOf } from "./support.ts";

const ADA = person("ada");

async function addTask(database: LodgeDatabase, clock: FixedClock, project: string) {
  await tasksOf(database, clock).change(project, agent(), {
    change: "created",
    id: "k-task00",
    title: "Draw the page",
    text: "",
    kind: "task",
    parent: null,
    assignee: "author",
    step: "",
    builtFrom: null,
  });
}
async function seeded() {
  const context = await setup();
  await context.projects.create("other", "author");
  for (const project of ["storage", "other"])
    await addTask(context.database, context.clock, project);
  const runs = new SqliteRuns(context.database, context.clock);
  let tokens = 0;
  const run = async (project: string, session: string) => {
    tokens += 1;
    const token: AgentToken = {
      id: `t-${String(tokens).padStart(6, "0")}`,
      project,
      role: null,
      label: `session ${session}`,
      issued: "2026-10-29T09:30:00+01:00",
      revoked: null,
      session: { id: session, task: "k-task00" },
      mintedBy: null,
    };
    await runs.start(
      project,
      person("author"),
      { change: "started", id: session, task: "k-task00", agent: "claude-code", token: token.id },
      { token, hash: `hash-${tokens}` },
    );
  };
  const end = async (project: string, session: string) => {
    await runs.change(project, person("author"), { change: "ended", id: session });
  };
  const placements = new SqlitePlacements(context.database, context.clock);
  const starts = new SqliteStartsSettings(context.database, context.clock);
  return { ...context, runs, run, end, placements, starts };
}

placementContract(seeded);

test("a_placement_needs_its_project_and_its_sessions_run", async () => {
  const { placements } = await seeded();
  await expect(placements.place("storage", placed({ session: "r-norun0" }))).rejects.toThrow(
    "no session named r-norun0",
  );
  await expect(placements.place("nosuch", placed({ session: "r-norun0" }))).rejects.toThrow(
    NotFound,
  );
});
test("each_placement_event_is_a_project_event_of_its_own_kind", async () => {
  const { database, placements, starts, run } = await seeded();
  await run("storage", "r-one000");
  const before = (await events(database)).length;
  await placements.place("storage", placed({ session: "r-one000" }));
  await placements.started("storage", "r-one000", "default", null);
  await placements.relayedUpTo("storage", "r-one000", 4);
  await starts.set("storage", "held", ADA);
  expect((await events(database)).slice(before).map((e) => [e.kind, e.project, e.actor])).toEqual([
    ["run-placed", "storage", "server"],
    ["run-placement-started", "storage", "server"],
    ["run-relayed", "storage", "server"],
    ["run-starts-setting", "storage", "ada"],
  ]);
});
test("a_placement_event_between_a_read_and_its_publish_does_not_reject_the_publish", async () => {
  const { store, placements, starts, run } = await seeded();
  await run("storage", "r-one000");
  const writes = [
    () => placements.place("storage", placed({ session: "r-one000" })),
    () => placements.started("storage", "r-one000", "default", null),
    () => placements.relayedUpTo("storage", "r-one000", 4),
    () => starts.set("storage", "held", ADA),
  ];
  for (const [n, write] of writes.entries()) {
    const [base] = await store.trees();
    await write();
    expect(
      await store.publish(base, new Map([[`lodge/attachments/d-aaaaaa/${n}.txt`, "a\n"]]), "a"),
    ).toBe(PublishOutcome.PUBLISHED);
  }
});
test("rebuild_restores_the_placements_and_the_starts_settings", async () => {
  const { database, placements, starts, run, end } = await seeded();
  for (const session of ["r-one000", "r-two000"]) await run("storage", session);
  await placements.place("storage", placed({ session: "r-one000" }));
  await placements.place("storage", placed({ session: "r-two000", parent: "r-one000", depth: 1 }));
  await placements.started("storage", "r-two000", "default", null);
  await placements.relayedUpTo("storage", "r-two000", 9);
  await end("storage", "r-one000");
  await starts.set("storage", "held", ADA);
  const rows = async () => ({
    placements: await database.db.selectFrom("placements").selectAll().execute(),
    starts: await database.db.selectFrom("starts_settings").selectAll().execute(),
  });
  const before = await rows();
  await rebuild(database);
  expect(await rows()).toEqual(before);
  expect(await placements.ofSession("storage", "r-two000")).toEqual({
    ...placed({ session: "r-two000", parent: "r-one000", depth: 1, mode: "default", relayed: 9 }),
    live: true,
  });
  expect(await starts.get("storage")).toBe("held");
});
test("the_starts_setting_is_at_once_until_set_and_kept_per_project", async () => {
  const { starts } = await seeded();
  expect(await starts.get("storage")).toBe("at-once");
  await starts.set("storage", "held", ADA);
  expect(await starts.get("storage")).toBe("held");
  expect(await starts.get("other")).toBe("at-once");
  await starts.set("storage", "at-once", ADA);
  expect(await starts.get("storage")).toBe("at-once");
  await expect(starts.set("nosuch", "held", ADA)).rejects.toThrow(NotFound);
});
test("a_stored_starts_value_other_than_at_once_answers_held", async () => {
  const { database, starts } = await seeded();
  await database.db
    .insertInto("starts_settings")
    .values({ project: "storage", value: "sometimes", seq: 1 })
    .execute();
  expect(await starts.get("storage")).toBe("held");
});
