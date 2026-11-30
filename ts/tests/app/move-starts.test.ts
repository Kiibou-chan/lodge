import { expect, test } from "bun:test";
import { movingStarts, type Positions } from "#app";
import { dispatchWorld, ROOT } from "./dispatch-world.ts";
import { at, StepWorld } from "./step-world.ts";

async function world(starts: "lodge" | "suggest" | "hand" = "lodge") {
  const s = new StepWorld();
  s.positions.set(ROOT, at(ROOT, "build"));
  s.change("review", { starts });
  const w = await dispatchWorld(s.deps());
  const positions: Positions = {
    of: async (_project, task) => s.positions.get(task) ?? null,
    all: async () => [...s.positions.values()],
    moves: async () => [],
    restore: async () => "already",
    move: async (_project, _writer, move) => {
      const next = at(move.task, move.to);
      s.positions.set(move.task, next);
      return next;
    },
  };
  const moving = movingStarts(positions, (project, task) => w.dispatch.enterStep(project, task));
  const move = () =>
    moving.move(
      "work",
      { kind: "lodge" },
      {
        task: ROOT,
        from: "build",
        to: "review",
        entry: 1,
        by: "",
        at: "",
        basis: "reported",
        reason: null,
        skipped: [],
        relayed: null,
        claims: [],
        rests: [],
        reverses: null,
      },
      null,
      null,
    );
  return { s, w, move };
}
test("a_move_starts_the_lodge_step_once_even_on_double_move_and_replay", async () => {
  const { s, w, move } = await world();
  await Promise.all([move(), move()]);
  await move();
  expect(w.hub.starts).toHaveLength(1);
  expect((await w.runs.runs("work")).at(-1)).toMatchObject({
    by: "server",
    place: { step: "review", role: "reviewer", entry: 1 },
  });
  expect(s.asked[0]).toMatchObject({ actor: { kind: "lodge" }, depth: 0 });
});
test("a_suggest_step_waits_for_acceptance_then_starts_as_lodge", async () => {
  const { w, move } = await world("suggest");
  await move();
  await move();
  expect(w.hub.starts).toEqual([]);
  const items = await w.items.open("work");
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ starter: "lodge", step: "review", entry: 1 });
  expect(
    await w.dispatch.acceptStart({ kind: "person", name: "ada" }, "work", items[0]?.id ?? "", 0),
  ).toMatchObject({ kind: "started" });
  expect((await w.runs.runs("work")).at(-1)?.by).toBe("server");
  expect(await w.items.open("work")).toEqual([]);
});
test("hand_starts_nothing_and_a_refused_gate_writes_no_start", async () => {
  const hand = await world("hand");
  await hand.move();
  expect(hand.w.hub.starts).toEqual([]);
  expect(await hand.w.items.open("work")).toEqual([]);
  const blocked = await world();
  blocked.s.refusals = ["parent is not ready"];
  await blocked.move();
  expect(blocked.w.hub.starts).toEqual([]);
  expect(await blocked.w.items.open("work")).toEqual([]);
});
test("a_lodge_start_frame_is_accepted_by_the_runner_protocol", async () => {
  const { w, move } = await world();
  await move();
  const { frame, parseToRunner } = await import("#core");
  const start = w.hub.starts[0]?.start;
  if (!start) throw new Error("missing start");
  expect(parseToRunner(frame(start))).toMatchObject({ kind: "parsed" });
});
test("a_new_entry_starts_again_and_an_old_suggest_offer_cannot_start_it", async () => {
  const lodge = await world();
  await lodge.move();
  lodge.s.positions.set(ROOT, at(ROOT, "review", 2));
  expect(await lodge.w.dispatch.enterStep("work", ROOT)).toMatchObject({ kind: "started" });
  expect(lodge.w.hub.starts).toHaveLength(2);
  const suggest = await world("suggest");
  await suggest.move();
  const [item] = await suggest.w.items.open("work");
  suggest.s.positions.set(ROOT, at(ROOT, "review", 2));
  expect(
    await suggest.w.dispatch.acceptStart(
      { kind: "person", name: "ada" },
      "work",
      item?.id ?? "",
      0,
    ),
  ).toMatchObject({ kind: "refused", why: expect.stringContaining("moved") });
  expect(suggest.w.hub.starts).toEqual([]);
});
test("lodge_chooses_the_steps_location_and_an_available_agent", async () => {
  const { s, w, move } = await world();
  w.hub.machines = [
    { id: "m-codex0", person: "ada", label: "desk", live: 0, agents: { codex: "read-only" } },
  ];
  s.change("review", { runsOn: "runner:m-codex0" });
  await move();
  expect(w.hub.starts[0]).toMatchObject({ machine: "m-codex0", start: { agent: "codex" } });
  const cloud = await world();
  cloud.s.change("review", { runsOn: "cloud" });
  await cloud.move();
  expect(cloud.w.hub.starts[0]?.start.agent).toBe("cloud");
});
test("a_suggest_offer_dismissed_during_acceptance_starts_no_run", async () => {
  const { w, move } = await world("suggest");
  await move();
  const [item] = await w.items.open("work");
  w.items.close = async () => false;
  await expect(
    w.dispatch.acceptStart({ kind: "person", name: "ada" }, "work", item?.id ?? "", 0),
  ).rejects.toThrow("no open start item");
  expect(w.hub.starts).toEqual([]);
});

test("dismissal_blocks_repeated_notifications_but_not_a_new_entry", async () => {
  const { s, w, move } = await world("suggest");
  await move();
  const [item] = await w.items.open("work");
  if (!item) throw new Error("missing start item");
  await w.items.close("work", item.id, "dismissed");
  await move();
  expect(await w.items.open("work")).toEqual([]);
  s.positions.set(ROOT, at(ROOT, "review", 2));
  expect(await w.dispatch.enterStep("work", ROOT)).toMatchObject({ kind: "waiting" });
  expect(await w.items.open("work")).toMatchObject([{ task: ROOT, step: "review", entry: 2 }]);
  expect(w.hub.starts).toEqual([]);
});
