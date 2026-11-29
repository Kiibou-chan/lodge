import { expect, test } from "bun:test";
import { agent } from "#app";
import { rebuild, SqliteStartItems } from "#store";
import { startServer, TASK } from "./move-starts-support.ts";

test("moving_to_lodge_places_one_run_with_lodges_identity_and_the_steps_role", async () => {
  const w = await startServer();
  await w.connect();
  expect(await w.move()).toMatchObject({ result: { position: { step: "review" } } });
  expect(w.received).toHaveLength(1);
  expect(w.received[0]).toMatchObject({ starter: "lodge", depth: 0, root: TASK });
  expect((await w.options.runs.runs("work"))[0]).toMatchObject({
    by: "server",
    place: { step: "review", entry: 1, role: "reviewer" },
  });
  expect((await w.runners.placements.ofSession("work", w.received[0]?.session ?? ""))?.live).toBe(
    true,
  );
  await w.database.close();
});
test("suggest_survives_rebuild_and_acceptance_rechecks_the_parent_gate", async () => {
  const w = await startServer("suggest");
  await w.connect();
  await w.move();
  expect(w.received).toEqual([]);
  const [item] = await w.options.startItems.open("work");
  if (!item) throw new Error("missing start item");
  expect(item).toMatchObject({ starter: "lodge", step: "review", entry: 1, person: "ada" });
  await rebuild(w.database);
  expect(await new SqliteStartItems(w.database, w.clock).open("work")).toEqual([item]);
  await w.moveParent();
  expect(
    await w.call("start-accept", { item: item?.id ?? "", seen: Number.MAX_SAFE_INTEGER }),
  ).toMatchObject({ result: { kind: "refused", why: expect.stringContaining("parent") } });
  expect(w.received).toEqual([]);
  await w.database.close();
});
test("offline_lodge_waits_as_a_start_and_acceptance_places_the_run_as_lodge", async () => {
  const w = await startServer();
  await w.move();
  const [item] = await w.options.startItems.open("work");
  if (!item) throw new Error("missing start item");
  expect(item).toMatchObject({ starter: "lodge", reason: "no-runner", entry: 1 });
  await w.connect();
  expect(
    await w.call("start-accept", { item: item?.id ?? "", seen: Number.MAX_SAFE_INTEGER }),
  ).toMatchObject({ result: { kind: "started" } });
  expect((await w.options.runs.runs("work"))[0]?.by).toBe("server");
  expect(await w.options.startItems.open("work")).toEqual([]);
  await w.database.close();
});
test("a_lodge_move_refuses_the_live_limit_and_a_child_before_its_parent", async () => {
  for (const limit of [true, false]) {
    const w = await startServer("lodge", { maxLive: 1 });
    await w.connect();
    if (limit) expect(await w.launch("build")).toMatchObject({ kind: "started" });
    else await w.moveParent();
    await w.move();
    expect(w.received).toHaveLength(limit ? 1 : 0);
    expect(await w.options.startItems.open("work")).toEqual([]);
    expect(w.logs.join(" ")).toContain(limit ? "live" : "parent");
    await w.database.close();
  }
});
test("project_tokens_roleless_sessions_and_excess_depth_start_no_step_run", async () => {
  const w = await startServer("hand", { maxDepth: 0 });
  await w.connect();
  const request = {
    project: "work",
    task: TASK,
    agent: "claude-code" as const,
    subject: null,
    seen: null,
    step: "review",
  };
  expect(await w.runners.dispatch.launch(agent(), request)).toMatchObject({
    kind: "refused",
    why: expect.stringContaining("project token"),
  });
  const plain = await w.launch(null);
  if (plain.kind !== "started") throw new Error("plain run failed");
  expect(
    await w.runners.dispatch.launch(agent(null, { id: plain.session, task: TASK }), {
      ...request,
      step: "build",
    }),
  ).toMatchObject({ kind: "refused", why: expect.stringContaining("no role") });
  const builder = await w.launch("build");
  if (builder.kind !== "started") throw new Error("builder run failed");
  // The source step uses go, so move before asking for the current review step.
  await w.move();
  expect(
    await w.runners.dispatch.launch(agent(null, { id: builder.session, task: TASK }), request),
  ).toMatchObject({ kind: "refused", why: expect.stringContaining("depth") });
  expect(w.received).toHaveLength(2);
  expect(await w.options.startItems.open("work")).toEqual([]);
  await w.database.close();
});
