import { expect, test } from "bun:test";
import { agent, person } from "#app";
import { events } from "./support.ts";
import {
  adopted,
  created,
  heldAct,
  heldState,
  moveOf,
  stamp,
  workflowOf,
} from "./workflow-support.ts";

const AUTHOR = person("author");
const REOPEN = {
  change: "reopened",
  id: "k-task00",
  reason: "a gap",
  where: "chat",
  when: null,
} as const;

test("an_agent_without_a_stamp_cannot_reopen_a_done_task", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  await context.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-task00", "build", "done"),
    {
      change: "done",
      id: "k-task00",
    },
    null,
  );
  const before = (await events(context.database)).length;
  const forged = { ...moveOf("k-task00", "done", "fix"), relayed: 99_999 };
  await expect(
    context.positions.move("storage", agent("builder"), forged, REOPEN, null),
  ).rejects.toThrow("only a person");
  expect((await events(context.database)).length).toBe(before);
  expect((await context.tasks.tasks("storage"))[0]?.state).toBe("done");
});
test("the_store_links_a_move_to_its_stamp_and_never_to_a_callers_relayed", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const seq = await heldAct(context);
  const go = { ...moveOf("k-task00", "build", "review"), basis: "go" as const };
  await context.positions.move(
    "storage",
    agent("builder"),
    go,
    null,
    stamp(seq, "act-applied", "open"),
  );
  expect(await heldState(context, seq)).toBe("flagged");
  expect((await context.positions.moves("storage", "k-task00")).at(-1)?.relayed).toBe(seq);
  const claimed = { ...moveOf("k-task00", "review", "fix"), relayed: seq };
  await context.positions.move("storage", AUTHOR, claimed, null, null);
  expect((await context.positions.moves("storage", "k-task00")).at(-1)?.relayed).toBeNull();
});
test.each(["constructor", "__proto__", "toString"])(
  "a_step_named_%s_counts_its_entries",
  async (name) => {
    const context = await adopted(["build", name, "review"]);
    await context.create(created("k-task00"));
    const at = await context.positions.move(
      "storage",
      AUTHOR,
      moveOf("k-task00", "build", name),
      null,
      null,
    );
    expect(at).toMatchObject({ step: name, entry: 1 });
    expect(at !== "already" && Object.hasOwn(at.entries, name) && at.entries[name]).toBe(1);
    await context.create(created("k-task01"));
    await context.workflows.set(
      "storage",
      AUTHOR,
      "v2",
      workflowOf("task", ["build", name, "review", "merge"]),
      {},
      null,
    );
    const placed = await context.tasks.change("storage", AUTHOR, created("k-task02"));
    expect(placed.id).toBe("k-task02");
    await context.positions.move(
      "storage",
      AUTHOR,
      moveOf("k-task01", "build", "review"),
      null,
      null,
    );
    expect(await context.positions.of("storage", "k-task01")).toMatchObject({ entry: 1 });
  },
);
test.each(["constructor", "__proto__", "toString"])(
  "adoption_of_a_free_text_step_named_%s_with_no_map_entry_places_at_the_first_step",
  async (name) => {
    const context = await adopted();
    await context.create(created("k-plan00", "plan"));
    await context.tasks.change("storage", AUTHOR, { change: "step", id: "k-plan00", step: name });
    await context.workflows.set(
      "storage",
      AUTHOR,
      "p",
      workflowOf("plan", ["plan", "build"]),
      {},
      null,
    );
    expect(await context.positions.of("storage", "k-plan00")).toMatchObject({ step: "plan" });
  },
);
test.each(["constructor", "__proto__"])("a_skipped_step_named_%s_is_listed", async (name) => {
  const context = await adopted();
  await context.create(created("k-plan00", "plan"));
  await context.tasks.change("storage", AUTHOR, { change: "step", id: "k-plan00", step: "late" });
  const plan = workflowOf("plan", [name, "plan"]);
  await context.workflows.set("storage", AUTHOR, "p", plan, { late: "plan" }, null);
  expect((await context.positions.moves("storage", "k-plan00"))[0]?.skipped).toEqual([name]);
});
test("a_relayed_moves_effect_and_writer_reach_its_held_row", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const seq = await heldAct(context);
  const relayed = { ...moveOf("k-task00", "build", "review"), relayed: seq, basis: "go" as const };
  const effect = { before: "build", after: "review" };
  const applied = { ...stamp(seq, "act-applied", "open"), effect };
  await context.positions.move("storage", agent("builder"), relayed, null, applied);
  const row = await context.database.db
    .selectFrom("held")
    .select("body")
    .where("seq", "=", seq)
    .executeTakeFirstOrThrow();
  expect(JSON.parse(new TextDecoder().decode(row.body))).toMatchObject({ effect });
  const [event] = (await events(context.database)).filter((e) => e.kind === "act-applied");
  expect(JSON.parse(new TextDecoder().decode(event?.body))).toMatchObject({ by: "agent", effect });
});
