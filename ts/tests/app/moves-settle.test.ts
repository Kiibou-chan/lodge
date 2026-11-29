import { expect, test } from "bun:test";
import {
  ArtefactKind,
  agent,
  Conflict,
  go,
  moveHandler,
  ProjectArtefacts,
  person,
  settleTask,
} from "#app";
import { created, moveOf, stamp } from "../store/workflow-support.ts";
import { CountingIds } from "./fakes.ts";
import { AUTHOR, BUILDER, movesWorld } from "./moves-world.ts";

async function reviewsWorld() {
  const w = await movesWorld();
  const stored = await w.workflows.current("storage", "task");
  if (!stored) throw new Error("missing workflow");
  await w.workflows.set(
    "storage",
    AUTHOR,
    "reviews",
    {
      ...stored.workflow,
      steps: stored.workflow.steps.map((s) =>
        s.name === "review"
          ? { ...s, movesOn: { kind: "findings", above: "minor" }, reviews: 2 }
          : s,
      ),
    },
    {},
    null,
  );
  await w.positions.move("storage", AUTHOR, moveOf("k-child0", "build", "review"), null, null);
  const ids = new CountingIds();
  const upload = async (actor = AUTHOR, text = "No findings.", name = "review.md") =>
    new ProjectArtefacts(w.artefacts, w.tasks, ids, "storage", actor).add({
      task: "k-child0",
      name,
      kind: ArtefactKind.REVIEW,
      mediaType: null,
      bytes: new TextEncoder().encode(text),
    });
  return { ...w, upload };
}
test("stored_findings_settle_only_after_two_distinct_qualifying_uploaders", async () => {
  const w = await reviewsWorld();
  await w.upload();
  await w.upload();
  expect(await settleTask(w.deps, "storage", "k-child0")).toBe("stay");
  await w.projects.addMember("storage", "bea", "member", AUTHOR);
  await w.upload(person("bea"), "No findings.", "second.md");
  expect(await settleTask(w.deps, "storage", "k-child0")).toBe("moved");
  expect((await w.positions.of("storage", "k-child0"))?.step).toBe("fix");
  expect((await w.positions.moves("storage", "k-child0")).at(-1)?.by).toBe("server");
});
test("a_failing_review_sends_back_without_waiting_for_the_second_reviewer", async () => {
  const w = await reviewsWorld();
  await w.upload(
    AUTHOR,
    "## Blocking\n- Missing guard.\n## Important\nNo findings.\n## Minor\nNo findings.\n",
  );
  expect(await settleTask(w.deps, "storage", "k-child0")).toBe("moved");
  expect((await w.positions.of("storage", "k-child0"))?.step).toBe("fix");
});
test("a_project_token_review_and_a_plain_sessions_review_move_nothing", async () => {
  const w = await reviewsWorld();
  await w.upload(agent("reviewer"));
  await w.upload(
    agent("reviewer", { id: "r-plain0", task: "k-child0" }),
    "No findings.",
    "plain.md",
  );
  expect(await settleTask(w.deps, "storage", "k-child0")).toBe("stay");
});
test("a_review_upload_on_an_unadopted_kind_stays", async () => {
  const w = await movesWorld();
  await w.tasks.change("storage", AUTHOR, created("k-unplcd"));
  expect(await settleTask(w.deps, "storage", "k-unplcd")).toBe("stay");
});
test("settling_retries_one_conflict_and_answers_the_second", async () => {
  const w = await reviewsWorld();
  await w.upload(
    AUTHOR,
    "## Blocking\n- Missing guard.\n## Important\nNo findings.\n## Minor\nNo findings.\n",
  );
  let calls = 0;
  const positions = {
    of: w.positions.of.bind(w.positions),
    all: w.positions.all.bind(w.positions),
    moves: w.positions.moves.bind(w.positions),
    restore: w.positions.restore.bind(w.positions),
    move: async () => {
      calls++;
      throw new Conflict("moved");
    },
  };
  expect(
    await settleTask({ ...w.deps, workflow: { ...w, positions } }, "storage", "k-child0"),
  ).toBe("conflict");
  expect(calls).toBe(2);
});
test("a_move_handler_replayed_after_the_task_reached_done_writes_nothing", async () => {
  const w = await movesWorld();
  await w.positions.move("storage", AUTHOR, moveOf("k-child0", "build", "sign"), null, null);
  const applied = await w.relay();
  const handler = moveHandler(w.deps, "go");
  await handler.apply("storage", BUILDER, { task: "k-child0" }, applied, { person: "author" });
  const before = await w.positions.moves("storage", "k-child0");
  expect(
    await handler.apply("storage", BUILDER, { task: "k-child0" }, applied, { person: "author" }),
  ).toBe("already");
  expect(await w.positions.moves("storage", "k-child0")).toEqual(before);
});
test("a_reopen_reversal_marks_done_and_restores_the_done_position", async () => {
  const w = await movesWorld();
  await w.positions.move("storage", AUTHOR, moveOf("k-child0", "build", "sign"), null, null);
  await go(w.deps, "storage", AUTHOR, "k-child0");
  const before = await w.positions.of("storage", "k-child0");
  const handler = moveHandler(w.deps, "reopen");
  const applied = await w.relay();
  const effect = await handler.apply(
    "storage",
    BUILDER,
    { task: "k-child0", target: "fix", reason: "Again" },
    applied,
    { person: "author" },
  );
  if (effect === "already") throw new Error("not applied");
  expect((await w.tasks.tasks("storage")).find((t) => t.id === "k-child0")?.state).toBe("open");
  await handler.reverse(
    "storage",
    AUTHOR,
    effect,
    "Undo",
    stamp(applied.seq, "act-reversed", "flagged"),
  );
  expect(await w.positions.of("storage", "k-child0")).toEqual(before);
  expect((await w.tasks.tasks("storage")).find((t) => t.id === "k-child0")?.state).toBe("done");
});
