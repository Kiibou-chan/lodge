import { expect, test } from "bun:test";
import type { KyselyPlugin } from "kysely";
import { type Actor, type ArtefactUpload, agent, Conflict } from "#app";
import { type LodgeDatabase, type PlaceReader, rebuild, SqliteArtefacts } from "#store";
import { setup } from "./support.ts";

const STAMP = "2026-10-29T09:30:00+01:00";
const builder: Actor = agent("builder");
const hex = (bytes: Uint8Array) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
function upload(extra: Partial<ArtefactUpload> = {}): ArtefactUpload {
  return {
    id: "a-000001",
    task: "k-000001",
    name: "page.html",
    kind: "mock",
    mediaType: "text/html",
    bytes: new Uint8Array([1, 2, 3]),
    review: null,
    ...extra,
  };
}
async function seeded() {
  const context = await setup();
  return { ...context, artefacts: new SqliteArtefacts(context.database, context.clock) };
}
const FACTS = {
  findings: [{ severity: "minor", text: "A nit." }],
  uploader: { run: "r-000001" },
} as const;
// The place as the transaction sees it: step review, entry 1, at the newest event's seq.
const placeInTransaction: PlaceReader = async (tx, project) => {
  const { seq } = await tx
    .selectFrom("events")
    .select((e) => e.fn.max("seq").as("seq"))
    .where("project", "=", project)
    .executeTakeFirstOrThrow();
  return { step: "review", entry: 1, seq: Number(seq) };
};
async function placed() {
  const context = await setup();
  return {
    ...context,
    artefacts: new SqliteArtefacts(context.database, context.clock, placeInTransaction),
  };
}
const REVIEW = new TextEncoder().encode("## Minor\n- A nit.\n");
const reviewUpload = (extra: Partial<ArtefactUpload> = {}) =>
  upload({
    name: "review.md",
    kind: "review",
    mediaType: "text/markdown",
    bytes: REVIEW,
    review: FACTS,
    ...extra,
  });
test("a_review_keeps_its_findings_uploader_and_position_through_rebuild", async () => {
  const { database, artefacts } = await placed();
  const first = await artefacts.upload("storage", builder, reviewUpload());
  await artefacts.upload("storage", builder, upload({ id: "a-000002" }));
  const second = await artefacts.upload(
    "storage",
    builder,
    reviewUpload({ review: { ...FACTS, findings: [], uploader: null } }),
  );
  const at = (seq: number | undefined) => ({ step: "review", entry: 1, placeSeq: (seq ?? 0) - 1 });
  const expected = [
    {
      artefact: first.id,
      version: 1,
      seq: first.versions[0]?.seq,
      ...FACTS,
      ...at(first.versions[0]?.seq),
    },
    {
      artefact: first.id,
      version: 2,
      seq: second.versions[1]?.seq,
      findings: [],
      uploader: null,
      ...at(second.versions[1]?.seq),
    },
  ];
  expect(await artefacts.reviews("storage", "k-000001")).toEqual(expected as never);
  expect(await artefacts.reviews("storage", "k-000002")).toEqual([]);
  await rebuild(database);
  expect(await artefacts.reviews("storage", "k-000001")).toEqual(expected as never);
  expect(await artefacts.bytes("storage", first.id, 1)).toEqual(REVIEW);
});
test("a_review_upload_without_facts_is_a_conflict_or_a_programming_error", async () => {
  const { artefacts } = await seeded();
  const bare = artefacts.upload("storage", builder, reviewUpload({ review: null }));
  await expect(bare).rejects.toThrow(
    new Error("a review upload carries what lodge read from it; the caller passed none"),
  );
  await expect(bare).rejects.not.toBeInstanceOf(Conflict);
  await artefacts.upload("storage", builder, reviewUpload());
  await expect(
    artefacts.upload("storage", builder, reviewUpload({ kind: null, review: null })),
  ).rejects.toThrow(Conflict);
  expect((await artefacts.reviews("storage", "k-000001")).length).toBe(1);
});
test("a_review_stored_without_a_place_reader_has_no_place", async () => {
  const { artefacts } = await seeded();
  const added = await artefacts.upload("storage", builder, reviewUpload());
  expect(await artefacts.reviews("storage", "k-000001")).toEqual([
    {
      artefact: added.id,
      version: 1,
      seq: added.versions[0]?.seq,
      ...FACTS,
      step: null,
      entry: null,
      placeSeq: null,
    },
  ] as never);
});
test("a_review_stored_before_findings_were_read_has_none", async () => {
  const { database, artefacts } = await seeded();
  const header = new TextEncoder().encode(
    JSON.stringify({
      id: "a-000009",
      task: "k-000001",
      name: "old.md",
      kind: "review",
      mediaType: "text/markdown",
      sha256: hex(REVIEW),
    }),
  );
  const body = new Uint8Array(4 + header.length + REVIEW.length);
  new DataView(body.buffer).setUint32(0, header.length);
  body.set(header, 4);
  body.set(REVIEW, 4 + header.length);
  await database.db
    .insertInto("events")
    .values({
      project: "storage",
      at: STAMP,
      actor: "agent",
      kind: "artefact-uploaded",
      path: null,
      body,
      message: null,
    })
    .execute();
  await rebuild(database);
  expect(await artefacts.reviews("storage", "k-000001")).toEqual([
    {
      artefact: "a-000009",
      version: 1,
      seq: expect.any(Number),
      findings: null,
      uploader: null,
      step: null,
      entry: null,
      placeSeq: null,
    },
  ] as never);
});
test("reading_a_tasks_reviews_reads_their_headers_and_not_their_bytes", async () => {
  const { database, clock, artefacts } = await placed();
  const bytes = new Uint8Array(1_000_000).fill(10);
  await artefacts.upload("storage", builder, reviewUpload({ bytes }));
  let largest = 0;
  const measuring: KyselyPlugin = {
    transformQuery: (args) => args.node,
    transformResult: async (args) => {
      for (const row of args.result.rows)
        for (const value of Object.values(row))
          if (value instanceof Uint8Array) largest = Math.max(largest, value.byteLength);
      return args.result;
    },
  };
  const measured = { ...database, db: database.db.withPlugin(measuring) } as LodgeDatabase;
  const reviews = await new SqliteArtefacts(measured, clock).reviews("storage", "k-000001");
  expect(reviews.map((r) => r.findings)).toEqual([FACTS.findings]);
  expect(largest).toBeGreaterThan(0);
  expect(largest).toBeLessThan(4096);
});
