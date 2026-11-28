import { expect, test } from "bun:test";
import { Conflict, NotFound, type Placement, type Placements } from "#app";

// A Placements with two projects, "storage" and "other", where run records a live session and
// end ends it.
export interface PlacementWorld {
  readonly placements: Placements;
  run(project: string, session: string): Promise<void>;
  end(project: string, session: string): Promise<void>;
}
export function placed(fields: Partial<Placement> & { session: string }): Placement {
  return {
    task: "k-task00",
    machine: "m-laptop",
    kind: "claude-code",
    mode: "",
    cloud: null,
    thread: `q-${fields.session.slice(2)}`,
    relayed: 0,
    starter: "person",
    parent: null,
    root: "k-task00",
    depth: 0,
    ...fields,
  };
}
async function put(world: PlacementWorld, project: string, placement: Placement): Promise<void> {
  await world.run(project, placement.session);
  await world.placements.place(project, placement);
}
export function placementContract(make: () => Promise<PlacementWorld>): void {
  test("a_placement_is_answered_live_until_its_run_ends", async () => {
    const world = await make();
    const { placements } = world;
    const one = placed({ session: "r-one000" });
    await put(world, "storage", one);
    expect(await placements.ofSession("storage", "r-one000")).toEqual({ ...one, live: true });
    expect(await placements.ofThread("storage", one.thread)).toEqual(one);
    expect(await placements.liveOn("m-laptop")).toEqual([{ project: "storage", placement: one }]);
    expect(await placements.ofSession("other", "r-one000")).toBeNull();
    await world.end("storage", "r-one000");
    expect(await placements.ofSession("storage", "r-one000")).toEqual({ ...one, live: false });
    expect(await placements.ofThread("storage", one.thread)).toBeNull();
    expect(await placements.liveOn("m-laptop")).toEqual([]);
  });
  // A runner's frames name a session by its r- ID alone, so no two live placements share one.
  test("place_refuses_a_session_id_a_live_placement_of_another_project_holds", async () => {
    const world = await make();
    await put(world, "storage", placed({ session: "r-same00", kind: "cloud" }));
    await world.run("other", "r-same00");
    const twin = placed({ session: "r-same00", machine: "m-desk00" });
    await expect(world.placements.place("other", twin)).rejects.toBeInstanceOf(Conflict);
    expect(await world.placements.ofSession("other", "r-same00")).toBeNull();
    await world.end("storage", "r-same00");
    await world.placements.place("other", twin);
    expect(await world.placements.ofSession("other", "r-same00")).not.toBeNull();
  });
  test("started_records_the_reported_mode_and_cloud_id_and_relayed_never_moves_back", async () => {
    const world = await make();
    const { placements } = world;
    await put(world, "storage", placed({ session: "r-cloud0", kind: "cloud" }));
    await placements.started("storage", "r-cloud0", "", "session_abc");
    await placements.relayedUpTo("storage", "r-cloud0", 7);
    await placements.relayedUpTo("storage", "r-cloud0", 5);
    const expected = placed({
      session: "r-cloud0",
      kind: "cloud",
      cloud: "session_abc",
      relayed: 7,
    });
    expect(await placements.ofCloud("storage", "session_abc")).toEqual(expected);
    expect(await placements.ofCloud("other", "session_abc")).toBeNull();
    expect(await placements.liveCloud()).toEqual([{ project: "storage", placement: expected }]);
    await world.end("storage", "r-cloud0");
    expect(await placements.ofCloud("storage", "session_abc")).toBeNull();
    expect(await placements.liveCloud()).toEqual([]);
  });
  test("started_refuses_a_cloud_id_a_live_placement_of_the_project_holds", async () => {
    const world = await make();
    const { placements } = world;
    for (const session of ["r-cloud1", "r-cloud2", "r-cloud3"])
      await put(world, "storage", placed({ session, kind: "cloud" }));
    await put(world, "other", placed({ session: "r-cloud4", kind: "cloud" }));
    await placements.started("storage", "r-cloud1", "", "session_abc");
    await placements.started("storage", "r-cloud1", "", "session_abc");
    await expect(placements.started("storage", "r-cloud2", "", "session_abc")).rejects.toThrow(
      new Conflict("cloud session session_abc is already the cloud ID of session r-cloud1"),
    );
    await placements.started("other", "r-cloud4", "", "session_abc");
    await world.end("storage", "r-cloud1");
    await placements.started("storage", "r-cloud3", "", "session_abc");
    expect((await placements.ofCloud("storage", "session_abc"))?.session).toBe("r-cloud3");
  });
  test("live_on_answers_every_project_of_the_machine", async () => {
    const world = await make();
    const a = placed({ session: "r-aaaaaa" }),
      b = placed({ session: "r-bbbbbb" }),
      c = placed({ session: "r-cccccc", machine: "m-desk00" });
    await put(world, "storage", a);
    await put(world, "other", b);
    await put(world, "storage", c);
    expect(await world.placements.liveOn("m-laptop")).toEqual([
      { project: "storage", placement: a },
      { project: "other", placement: b },
    ]);
  });
  test("below_finds_every_live_descendant_and_no_sibling", async () => {
    const world = await make();
    const top = placed({ session: "r-top000" }),
      child = placed({ session: "r-child0", parent: "r-top000", depth: 1 }),
      grand = placed({ session: "r-grand0", parent: "r-child0", depth: 2 }),
      gone = placed({ session: "r-gone00", parent: "r-top000", depth: 1 }),
      sibling = placed({ session: "r-sib000" });
    for (const p of [top, child, grand, gone, sibling]) await put(world, "storage", p);
    await world.end("storage", "r-gone00");
    expect(await world.placements.below("storage", "r-top000")).toEqual([child, grand]);
    expect(await world.placements.below("storage", "r-sib000")).toEqual([]);
  });
  test("counts_answer_the_live_and_the_total_placements_of_a_sessions_chain", async () => {
    const world = await make();
    await put(world, "storage", placed({ session: "r-one000" }));
    await put(world, "storage", placed({ session: "r-two000", parent: "r-one000", depth: 1 }));
    await put(world, "storage", placed({ session: "r-three0", parent: "r-two000", depth: 2 }));
    await put(world, "storage", placed({ session: "r-else00" }));
    await put(world, "other", placed({ session: "r-four00", parent: "r-one000", depth: 1 }));
    await world.end("storage", "r-two000");
    const members = ["r-one000", "r-two000", "r-three0"];
    const chain = { top: "r-one000", live: 2, total: 3, members };
    expect(await world.placements.counts("storage", "r-three0")).toEqual(chain);
    expect(await world.placements.counts("storage", "r-one000")).toEqual(chain);
    expect(await world.placements.counts("storage", "r-else00")).toEqual({
      top: "r-else00",
      live: 1,
      total: 1,
      members: ["r-else00"],
    });
  });
  test("on_machine_answers_a_sessions_placement_on_that_machine_ended_or_live", async () => {
    const world = await make();
    const one = placed({ session: "r-one000" });
    await put(world, "other", one);
    expect(await world.placements.onMachine("m-laptop", "r-one000")).toEqual({
      project: "other",
      placement: { ...one, live: true },
    });
    await world.end("other", "r-one000");
    expect(await world.placements.onMachine("m-laptop", "r-one000")).toEqual({
      project: "other",
      placement: { ...one, live: false },
    });
    expect(await world.placements.onMachine("m-desk00", "r-one000")).toBeNull();
    expect(await world.placements.onMachine("m-laptop", "r-n0ne00")).toBeNull();
  });
  test("a_session_is_placed_once_and_only_a_placed_session_changes", async () => {
    const world = await make();
    await put(world, "storage", placed({ session: "r-one000" }));
    await expect(
      world.placements.place("storage", placed({ session: "r-one000" })),
    ).rejects.toThrow(Conflict);
    await expect(world.placements.started("storage", "r-nosuch", "default", null)).rejects.toThrow(
      NotFound,
    );
    await expect(world.placements.relayedUpTo("storage", "r-nosuch", 3)).rejects.toThrow(NotFound);
  });
}
