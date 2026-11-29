import { expect, test } from "bun:test";
import { Role, withSteps } from "#app";
import { moveOf } from "../store/workflow-support.ts";
import { AUTHOR, movesWorld } from "./moves-world.ts";

const empty = { waitingFor: async () => [] };
async function world() {
  const w = await movesWorld();
  await w.projects.addMember("storage", "bea", Role.MEMBER, AUTHOR);
  return { ...w, source: withSteps(empty, w.deps) };
}
test("a_member_assignee_without_move_rights_leaves_the_go_with_the_owner", async () => {
  const w = await world();
  try {
    await w.tasks.change("storage", AUTHOR, {
      change: "assigned",
      id: "k-child0",
      assignee: "bea",
    });
    expect(
      (await w.source.waitingFor("storage", "author")).filter((i) => i.kind === "go"),
    ).toHaveLength(1);
    expect(await w.source.waitingFor("storage", "bea")).toEqual([]);
  } finally {
    await w.database.close();
  }
});
test("a_named_person_receives_the_go_before_the_assignee", async () => {
  const w = await world();
  try {
    const flow = await w.workflows.current("storage", "task");
    if (!flow) throw new Error("missing workflow");
    await w.tasks.change("storage", AUTHOR, {
      change: "assigned",
      id: "k-child0",
      assignee: "author",
    });
    await w.workflows.set(
      "storage",
      AUTHOR,
      "named",
      {
        ...flow.workflow,
        steps: flow.workflow.steps.map((s) => ({ ...s, acts: { kind: "person", name: "bea" } })),
      },
      {},
      null,
    );
    expect((await w.source.waitingFor("storage", "bea")).map((i) => i.kind)).toEqual(["go"]);
    expect(await w.source.waitingFor("storage", "author")).toEqual([]);
  } finally {
    await w.database.close();
  }
});
test("a_third_fix_round_is_a_waiting_flag_without_answers", async () => {
  const w = await world();
  try {
    const flow = await w.workflows.current("storage", "task");
    if (!flow) throw new Error("missing workflow");
    await w.workflows.set(
      "storage",
      AUTHOR,
      "fix",
      {
        ...flow.workflow,
        steps: flow.workflow.steps.map((s) => (s.name === "review" ? { ...s, onPass: "sign" } : s)),
      },
      {},
      null,
    );
    for (let round = 0; round < 3; round++) {
      await w.positions.move(
        "storage",
        AUTHOR,
        moveOf("k-child0", round ? "review" : "build", "fix"),
        null,
        null,
      );
      await w.positions.move("storage", AUTHOR, moveOf("k-child0", "fix", "review"), null, null);
    }
    const items = await w.source.waitingFor("storage", "author");
    expect(items.find((i) => i.kind === "flag")).toMatchObject({
      task: { id: "k-child0" },
      flags: [{ kind: "fix-round", step: "fix", round: 3 }],
      answers: [],
    });
    await w.positions.move(
      "storage",
      AUTHOR,
      moveOf("k-child0", "review", "done"),
      { change: "done", id: "k-child0" },
      null,
    );
    const done = await w.source.waitingFor("storage", "author");
    expect(done.map((i) => i.kind)).toEqual(["flag"]);
    expect(done[0]?.task?.step).toBe("done");
  } finally {
    await w.database.close();
  }
});
