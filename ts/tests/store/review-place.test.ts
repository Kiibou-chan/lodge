import { expect, test } from "bun:test";
import { type ArtefactUpload, agent, person } from "#app";
import { rebuild, SqliteArtefacts, taskPlace } from "#store";
import { adopted, created, moveOf } from "./workflow-support.ts";

const AUTHOR = person("author");
const REVIEW = new TextEncoder().encode("## Minor\n- A nit.\n");
function reviewOf(id: string, task: string): ArtefactUpload {
  return {
    id,
    task,
    name: "review.md",
    kind: "review",
    mediaType: "text/markdown",
    bytes: REVIEW,
    review: { findings: [{ severity: "minor", text: "A nit." }], uploader: { run: "r-000001" } },
  };
}
const placeOf = (review: {
  step: string | null;
  entry: number | null;
  placeSeq: number | null;
}) => ({
  step: review.step,
  entry: review.entry,
  placeSeq: review.placeSeq,
});

test("a_review_on_sqlite_is_stored_with_the_step_entry_and_move_its_task_stands_at", async () => {
  const context = await adopted();
  const { database, clock, positions } = context;
  const artefacts = new SqliteArtefacts(database, clock, taskPlace);
  await context.create(created("k-task00"));
  await positions.move("storage", AUTHOR, moveOf("k-task00", "build", "review"), null, null);
  await artefacts.upload("storage", agent("reviewer"), reviewOf("a-000001", "k-task00"));
  await positions.move("storage", AUTHOR, moveOf("k-task00", "review", "fix"), null, null);
  await positions.move("storage", AUTHOR, moveOf("k-task00", "fix", "review"), null, null);
  await artefacts.upload("storage", agent("reviewer"), reviewOf("a-000002", "k-task00"));
  const moves = await positions.moves("storage", "k-task00");
  const expected = [
    { step: "review", entry: 1, placeSeq: moves[1]?.seq ?? null },
    { step: "review", entry: 2, placeSeq: moves[3]?.seq ?? null },
  ];
  expect((await artefacts.reviews("storage", "k-task00")).map(placeOf)).toEqual(expected);
  await rebuild(database);
  expect((await artefacts.reviews("storage", "k-task00")).map(placeOf)).toEqual(expected);
});
test("a_review_on_a_task_with_no_step_is_stored_with_no_place", async () => {
  const { database, clock } = await adopted();
  const artefacts = new SqliteArtefacts(database, clock, taskPlace);
  await artefacts.upload("storage", agent("reviewer"), reviewOf("a-000001", "k-nostep"));
  expect((await artefacts.reviews("storage", "k-nostep")).map(placeOf)).toEqual([
    { step: null, entry: null, placeSeq: null },
  ]);
});
