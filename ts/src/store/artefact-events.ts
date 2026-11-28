import { type Kysely, type Selectable, sql, type Transaction } from "kysely";
import type { Artefact, ArtefactKind, ReviewReading, StoredReview } from "#app";
import { decodeUtf8, encodeUtf8 } from "#core";
import type { Tables } from "./schema.ts";

export const ARTEFACT_UPLOADED = "artefact-uploaded";
interface UploadHeader {
  readonly id: string;
  readonly task: string;
  readonly name: string;
  readonly kind: ArtefactKind;
  readonly mediaType: string;
  readonly sha256: string;
  readonly review?: StoredFacts;
}
// What lodge read from a review and where its task stood, as the upload event holds them.
interface StoredFacts extends ReviewReading {
  readonly step: string | null;
  readonly entry: number | null;
  readonly placeSeq: number | null;
}
// An upload event's body: the header's length in four bytes, big-endian, the header as JSON in
// UTF-8, then the version's bytes as they came, held nowhere else.
export function uploadBody(header: UploadHeader, bytes: Uint8Array): Uint8Array {
  const head = encodeUtf8(JSON.stringify(header));
  const body = new Uint8Array(4 + head.length + bytes.length);
  new DataView(body.buffer).setUint32(0, head.length);
  body.set(head, 4);
  body.set(bytes, 4 + head.length);
  return body;
}
function unpacked(body: Uint8Array): { header: UploadHeader; bytes: Uint8Array } {
  const length = new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(0);
  return {
    header: JSON.parse(decodeUtf8(body.subarray(4, 4 + length))) as UploadHeader,
    bytes: body.subarray(4 + length),
  };
}
export async function applyArtefactEvent(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<void> {
  const { header, bytes } = unpacked(row.body);
  const last = await tx
    .selectFrom("artefacts")
    .select((eb) => eb.fn.max("version").as("version"))
    .where("project", "=", row.project)
    .where("id", "=", header.id)
    .executeTakeFirst();
  await tx
    .insertInto("artefacts")
    .values({
      project: row.project,
      id: header.id,
      version: (last?.version ?? 0) + 1,
      task: header.task,
      name: header.name,
      kind: header.kind,
      media_type: header.mediaType,
      size: bytes.length,
      sha256: header.sha256,
      actor: row.actor,
      at: row.at,
      seq: row.seq,
    })
    .execute();
}
// The project's artefacts with every version, in order of creation, or those on one task.
export async function projectArtefacts(
  db: Kysely<Tables>,
  project: string,
  task?: string,
): Promise<Artefact[]> {
  let query = db.selectFrom("artefacts").selectAll().where("project", "=", project);
  if (task !== undefined) query = query.where("task", "=", task);
  const rows = await query.orderBy("seq", "asc").execute();
  const found = new Map<string, Artefact>();
  for (const row of rows) {
    const version = {
      version: row.version,
      size: row.size,
      sha256: row.sha256,
      mediaType: row.media_type,
      by: row.actor,
      at: row.at,
      seq: row.seq,
    };
    const before = found.get(row.id);
    found.set(
      row.id,
      before
        ? { ...before, versions: [...before.versions, version] }
        : {
            id: row.id,
            task: row.task,
            name: row.name,
            kind: row.kind as ArtefactKind,
            versions: [version],
          },
    );
  }
  return [...found.values()];
}
export async function versionBytes(
  db: Kysely<Tables>,
  project: string,
  id: string,
  version: number,
): Promise<Uint8Array | null> {
  const row = await db
    .selectFrom("artefacts")
    .innerJoin("events", "events.seq", "artefacts.seq")
    .select("events.body")
    .where("artefacts.project", "=", project)
    .where("artefacts.id", "=", id)
    .where("artefacts.version", "=", version)
    .executeTakeFirst();
  return row ? unpacked(new Uint8Array(row.body)).bytes : null;
}
// The review versions on a task in upload order, each with what lodge read when it was uploaded.
export async function taskReviews(
  db: Kysely<Tables>,
  project: string,
  task: string,
): Promise<StoredReview[]> {
  const rows = await db
    .selectFrom("artefacts")
    .innerJoin("events", "events.seq", "artefacts.seq")
    .select(["artefacts.id", "artefacts.version", "artefacts.seq"])
    .select(sql<Uint8Array>`substr(events.body, 1, 4)`.as("length"))
    .where("artefacts.project", "=", project)
    .where("artefacts.task", "=", task)
    .where("artefacts.kind", "=", "review")
    .orderBy("artefacts.seq", "asc")
    .execute();
  const reviews: StoredReview[] = [];
  for (const row of rows) {
    const bytes = new Uint8Array(row.length);
    const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
    const { header } = await db
      .selectFrom("events")
      .select(sql<Uint8Array>`substr(body, 5, ${length})`.as("header"))
      .where("seq", "=", row.seq)
      .executeTakeFirstOrThrow();
    const read = (JSON.parse(decodeUtf8(new Uint8Array(header))) as UploadHeader).review;
    reviews.push({
      artefact: row.id,
      version: row.version,
      seq: row.seq,
      findings: read?.findings ?? null,
      uploader: read?.uploader ?? null,
      step: read?.step ?? null,
      entry: read?.entry ?? null,
      placeSeq: read?.placeSeq ?? null,
    });
  }
  return reviews;
}
export async function artefactHead(
  db: Kysely<Tables>,
  project: string,
  id: string,
): Promise<{ readonly name: string; readonly task: string } | null> {
  const row = await db
    .selectFrom("artefacts")
    .select(["name", "task"])
    .where("project", "=", project)
    .where("id", "=", id)
    .where("version", "=", 1)
    .executeTakeFirst();
  return row ?? null;
}
