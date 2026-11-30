import { expect, test } from "bun:test";
import { rebuild } from "#store";
import {
  AUTHOR,
  FLOW,
  PARENT,
  PROJECT,
  refused,
  TASK,
  type World,
  world,
} from "./brief-freshness-world.ts";

test("reading_build_then_moving_to_review_refuses_the_stale_launch_and_replays", async () => {
  const c = await world();
  const seen = await c.lastEvent(PROJECT, TASK);
  expect((await c.brief()).workflow?.position.step).toBe("build");
  await c.move();
  const after = await c.brief();
  expect(after.workflow?.position.step).toBe("review");
  expect(await c.launch(seen)).toEqual(refused);
  expect(await c.lastEvent(PROJECT, TASK)).toBeGreaterThan(seen);
  const fresh = await c.lastEvent(PROJECT, TASK);
  expect(await c.launch(fresh)).toHaveProperty("id", TASK);
  await rebuild(c.database);
  expect(await c.brief()).toEqual(after);
  expect(await c.lastEvent(PROJECT, TASK)).toBe(fresh);
});

const changes: Record<string, (c: World) => Promise<unknown>> = {
  workflow_version: (c) =>
    c.ports.workflow.workflows.set(PROJECT, AUTHOR, "updated", FLOW, {}, null),
  claim_check: (c) =>
    c.ports.workflow.claims.record(PROJECT, AUTHOR, {
      task: TASK,
      step: "build",
      entry: 1,
      item: "committed",
      kind: "commit",
      outcome: "unknown",
      reason: "no repository set",
      settings: 0,
      withdrawn: false,
      at: "",
    }),
  parent_input: (c) =>
    c.ports.artefacts.upload(PROJECT, AUTHOR, {
      id: "a-aaaaaa",
      task: PARENT,
      name: "page.html",
      kind: "mock",
      mediaType: "text/html",
      bytes: new Uint8Array([1]),
      review: null,
    }),
};
for (const [name, change] of Object.entries(changes))
  test(`${name}_invalidates_the_read_brief`, async () => {
    const c = await world();
    const before = await c.brief(),
      seen = await c.lastEvent(PROJECT, TASK);
    await change(c);
    expect(await c.brief()).not.toEqual(before);
    expect(await c.launch(seen)).toEqual(refused);
  });

test("silence_settings_invalidate_seen_but_elapsed_time_alone_is_advisory", async () => {
  const c = await world();
  await c.ports.runs.start(
    PROJECT,
    AUTHOR,
    {
      change: "started",
      id: "r-aaaaaa",
      task: TASK,
      agent: "claude-code",
      token: "t-aaaaaa",
    },
    {
      token: {
        id: "t-aaaaaa",
        project: PROJECT,
        role: null,
        label: "session",
        issued: "",
        revoked: null,
        session: { id: "r-aaaaaa", task: TASK },
        mintedBy: null,
      },
      hash: "hash",
    },
  );
  const seen = await c.lastEvent(PROJECT, TASK);
  expect((await c.brief()).flags).toEqual([]);
  await c.clock.sleep(31 * 60);
  expect((await c.brief()).flags).toHaveLength(1);
  expect(await c.lastEvent(PROJECT, TASK)).toBe(seen);
  expect(await c.launch(seen)).toHaveProperty("id", TASK);
  await c.ports.workflow.settings.set(
    PROJECT,
    AUTHOR,
    {
      repository: null,
      remote: "origin",
      base: "main",
      silentAfter: 60,
    },
    null,
    null,
  );
  expect((await c.brief()).flags).toEqual([]);
  expect(await c.launch(seen)).toEqual(refused);
});

test("confirming_a_relayed_move_invalidates_its_unconfirmed_brief", async () => {
  const c = await world();
  const seq = await c.store.hold({
    kind: "act",
    project: PROJECT,
    act: "go",
    person: "author",
    by: "agent builder",
    task: TASK,
    words: "Go ahead.",
    where: "chat",
    when: null,
    payload: {},
  });
  await c.ports.workflow.positions.move(
    PROJECT,
    AUTHOR,
    {
      task: TASK,
      from: "build",
      to: "review",
      entry: 0,
      basis: "go",
      by: "",
      reason: null,
      skipped: [],
      relayed: null,
      claims: [],
      rests: [],
      reverses: null,
      at: "",
    },
    null,
    { seq, event: "act-applied", from: "open", by: "agent" },
  );
  expect((await c.brief()).workflow?.moves.at(-1)?.confirmed).toBe(false);
  const seen = await c.lastEvent(PROJECT, TASK);
  await c.store.mark({ seq, event: "act-approved", from: "flagged", by: "person" }, null);
  expect((await c.brief()).workflow?.moves.at(-1)?.confirmed).toBe(true);
  expect(await c.launch(seen)).toEqual(refused);
});

test("withdrawing_a_check_invalidates_the_brief_and_replays", async () => {
  const c = await world(),
    settings = c.ports.workflow.settings;
  const configured = await settings.set(
    PROJECT,
    AUTHOR,
    {
      repository: null,
      remote: "origin",
      base: "main",
      silentAfter: 30,
    },
    null,
    null,
  );
  if (configured === "already") throw new Error("settings not written");
  await c.ports.workflow.claims.record(PROJECT, AUTHOR, {
    task: TASK,
    step: "build",
    entry: 1,
    item: "committed",
    kind: "commit",
    outcome: "confirmed",
    reason: "checked",
    settings: configured.seq,
    withdrawn: false,
    at: "",
  });
  const seen = await c.lastEvent(PROJECT, TASK);
  await settings.set(PROJECT, AUTHOR, configured, configured.seq, null);
  const after = await c.brief();
  expect(after.workflow?.checklist[0]?.check?.withdrawn).toBe(true);
  expect(await c.launch(seen)).toEqual(refused);
  await rebuild(c.database);
  expect(await c.brief()).toEqual(after);
  expect(await c.lastEvent(PROJECT, TASK)).toBeGreaterThan(seen);
});

test("unrelated_workflow_evidence_and_other_projects_do_not_invalidate_seen", async () => {
  const c = await world();
  await c.ports.workflow.workflows.set(
    PROJECT,
    AUTHOR,
    "plan flow",
    { ...FLOW, kind: "plan" },
    {},
    null,
  );
  const seen = await c.lastEvent(PROJECT, TASK);
  await c.ports.workflow.claims.record(PROJECT, AUTHOR, {
    task: PARENT,
    step: "build",
    entry: 1,
    item: "committed",
    kind: "commit",
    outcome: "unknown",
    reason: "no repository set",
    settings: 0,
    withdrawn: false,
    at: "",
  });
  await c.ports.workflow.workflows.set(
    PROJECT,
    AUTHOR,
    "plan flow",
    { ...FLOW, kind: "plan" },
    {},
    null,
  );
  await c.projects.create("elsewhere", "author");
  await c.ports.workflow.settings.set(
    "elsewhere",
    AUTHOR,
    {
      repository: null,
      remote: "origin",
      base: "main",
      silentAfter: 60,
    },
    null,
    null,
  );
  expect(await c.lastEvent(PROJECT, TASK)).toBe(seen);
  expect(await c.lastEvent(PROJECT, "k-none00")).toBe(0);
  expect(await c.lastEvent("elsewhere", TASK)).toBe(0);
});
