import type { Transaction } from "kysely";
import {
  type Actor,
  type Artefact,
  type Artefacts,
  type ArtefactUpload,
  actorText,
  type Clock,
  Conflict,
  NotFound,
  type StoredReview,
  stampOf,
  type TaskPlace,
  uploadTarget,
} from "#app";
import {
  ARTEFACT_UPLOADED,
  projectArtefacts,
  taskReviews,
  uploadBody,
  versionBytes,
} from "./artefact-events.ts";
import { appendEvents } from "./events.ts";
import { touchHead } from "./read-tree.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import { type AfterTaskChange, SqliteTasks } from "./tasks.ts";

/** @public */
// Where a task stands, read in the transaction that writes a review to it.
export type PlaceReader = (
  tx: Transaction<Tables>,
  project: string,
  task: string,
) => Promise<TaskPlace | null>;
export class SqliteArtefacts implements Artefacts {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
    private readonly placeOf: PlaceReader | null = null,
  ) {}
  async artefacts(project: string, task?: string): Promise<readonly Artefact[]> {
    return this.database.db.transaction().execute(async (tx) => {
      const head = await tx
        .selectFrom("heads")
        .select("project")
        .where("project", "=", project)
        .executeTakeFirst();
      if (!head) throw new NotFound(`no project named ${project}`);
      return projectArtefacts(tx, project, task);
    });
  }
  async upload(project: string, actor: Actor, upload: ArtefactUpload): Promise<Artefact> {
    const by = actorText(actor);
    const sha256 = new Bun.CryptoHasher("sha256").update(upload.bytes).digest("hex");
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, project))) throw new NotFound(`no project named ${project}`);
      const all = await projectArtefacts(tx, project);
      const existing = all.find((a) => a.task === upload.task && a.name === upload.name);
      if (!existing && all.some((a) => a.id === upload.id))
        throw new Conflict(`an artefact already exists under ID ${upload.id}`);
      const { id, kind } = uploadTarget(existing, upload);
      const { task, name, mediaType, review } = upload;
      const header = { id, task, name, kind, mediaType, sha256 };
      const place = kind === "review" && review ? await this.placeOf?.(tx, project, task) : null;
      const facts = review && {
        ...review,
        step: place?.step ?? null,
        entry: place?.entry ?? null,
        placeSeq: place?.seq ?? null,
      };
      const body = uploadBody(
        kind === "review" && facts ? { ...header, review: facts } : header,
        upload.bytes,
      );
      await appendEvents(tx, project, by, stampOf(this.clock.now()), [
        { kind: ARTEFACT_UPLOADED, path: null, body, message: null },
      ]);
      const after = (await projectArtefacts(tx, project)).find((a) => a.id === id);
      if (!after) throw new Error(`artefact ${id} was not recorded`);
      return after;
    });
  }
  async bytes(project: string, id: string, version: number): Promise<Uint8Array | null> {
    return versionBytes(this.database.db, project, id, version);
  }
  async reviews(project: string, task: string): Promise<readonly StoredReview[]> {
    return taskReviews(this.database.db, project, task);
  }
  // Whether project holds an artefact under id; the check a task's built-from link asks.
  async exists(project: string, id: string): Promise<boolean> {
    const row = await this.database.db
      .selectFrom("artefacts")
      .select("id")
      .where("project", "=", project)
      .where("id", "=", id)
      .executeTakeFirst();
    return row !== undefined;
  }
}
// The tasks the server runs: a task is built only from an artefact of its own project.
export function tasksCheckingArtefacts(
  database: LodgeDatabase,
  clock: Clock,
  artefacts: SqliteArtefacts,
  after: AfterTaskChange | null = null,
): SqliteTasks {
  return new SqliteTasks(database, clock, (project, id) => artefacts.exists(project, id), after);
}
