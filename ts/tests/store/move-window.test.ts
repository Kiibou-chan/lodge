import { expect, test } from "bun:test";
import { person } from "#app";
import { SqliteArtefacts, SqliteRuns } from "#store";
import { events } from "./support.ts";
import { adopted, created, moveOf } from "./workflow-support.ts";

const AUTHOR = person("author");
test.each(["upload", "run", "rests"])("restore_checks_%s_inside_its_transaction", async (cause) => {
  const w = await adopted();
  await w.create(created("k-task00"));
  await w.create(created("k-task01"));
  await w.positions.move("storage", AUTHOR, moveOf("k-task00", "build", "review"), null, null);
  const move = (await w.positions.moves("storage", "k-task00")).at(-1);
  if (!move) throw new Error("missing move");
  if (cause === "upload")
    await new SqliteArtefacts(w.database, w.clock).upload("storage", AUTHOR, {
      id: "a-report",
      task: "k-task00",
      name: "report.txt",
      kind: "report",
      bytes: new Uint8Array(),
      mediaType: "text/plain",
      review: null,
    });
  if (cause === "run")
    await new SqliteRuns(w.database, w.clock).start(
      "storage",
      AUTHOR,
      { change: "started", id: "r-next00", task: "k-task00", agent: "builder", token: "tok-next" },
      {
        token: {
          id: "tok-next",
          project: "storage",
          label: "run",
          role: null,
          issued: "now",
          revoked: null,
          mintedBy: null,
          session: { id: "r-next00", task: "k-task00" },
        },
        hash: "hash",
      },
    );
  if (cause === "rests")
    await w.positions.move(
      "storage",
      AUTHOR,
      { ...moveOf("k-task01", "build", "review"), rests: [move.seq] },
      null,
      null,
    );
  const before = (await events(w.database)).length;
  await expect(w.positions.restore("storage", AUTHOR, move.seq, "Undo", null)).rejects.toThrow(
    "send it back instead",
  );
  expect((await events(w.database)).length).toBe(before);
  expect((await w.positions.of("storage", "k-task00"))?.step).toBe("review");
});
