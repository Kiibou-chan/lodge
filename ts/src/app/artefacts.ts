import type { Task } from "#core";
import { Conflict, Forbidden, LodgeError, NotFound } from "./errors.ts";
import type { Actor, IdSource } from "./ports.ts";
import {
  type ReviewReading,
  readingLines,
  readReview,
  type StoredReview,
} from "./review-upload.ts";
import { ownTask } from "./session-rules.ts";
import type { Tasks } from "./tasks.ts";
import { plainNameProblem } from "./write-attachments.ts";
import { mintUnused } from "./writes.ts";

export const ArtefactKind = {
  MOCK: "mock",
  REPORT: "report",
  REVIEW: "review",
  BRIEF: "brief",
  PLAN: "plan",
  OTHER: "other",
} as const;
export type ArtefactKind = (typeof ArtefactKind)[keyof typeof ArtefactKind];
// In base64 these are 8000000 characters, inside the 8 MiB request body.
export const MAX_ARTEFACT_BYTES = 6_000_000;
const DEFAULT_MEDIA_TYPE = "application/octet-stream";
const MEDIA_TYPE = /^[!-~](?:[ -~]{0,98}[!-~])?$/u;
export interface ArtefactVersion {
  readonly version: number;
  readonly size: number;
  readonly sha256: string;
  // A label given by the uploader; nothing is served under it.
  readonly mediaType: string;
  readonly by: string;
  readonly at: string;
  // The sequence number of the event holding the bytes.
  readonly seq: number;
}
export interface Artefact {
  readonly id: string;
  readonly task: string;
  readonly name: string;
  readonly kind: ArtefactKind;
  readonly versions: readonly ArtefactVersion[];
}
export interface ArtefactUpload {
  // The ID of a new artefact, used when the task holds none of this name.
  readonly id: string;
  readonly task: string;
  readonly name: string;
  // null: other for a new artefact, the artefact's own for a new version.
  readonly kind: ArtefactKind | null;
  readonly mediaType: string;
  readonly bytes: Uint8Array;
  // What lodge read from a review; null for every other kind.
  readonly review: ReviewReading | null;
}
export interface Artefacts {
  // The project's artefacts in order of creation, or those on one task; NotFound when there is
  // no project.
  artefacts(project: string, task?: string): Promise<readonly Artefact[]>;
  // Record upload as the next version of the task's artefact of that name, or as version 1 of a
  // new artefact under upload.id, refusing as uploadTarget does; answer the artefact after it.
  upload(project: string, actor: Actor, upload: ArtefactUpload): Promise<Artefact>;
  // The bytes of one version, or null when there is no such version.
  bytes(project: string, id: string, version: number): Promise<Uint8Array | null>;
  // The review versions on a task, in the order they were uploaded.
  reviews(project: string, task: string): Promise<readonly StoredReview[]>;
}
export interface ArtefactAdded {
  readonly artefact: Artefact;
  readonly version: ArtefactVersion;
  readonly review: StoredReview | null;
  // lodge's reading of a review, a line for the count and one per finding; empty for other kinds.
  readonly reading: readonly string[];
}
export interface ArtefactListed {
  readonly items: readonly Artefact[];
}
export interface ArtefactGot {
  readonly artefact: Artefact;
  readonly version: ArtefactVersion;
  readonly bytes: Uint8Array;
}
// The artefact an upload lands on and its kind; an existing artefact keeps its kind, and a review
// is stored only with what lodge read from it.
export function uploadTarget(
  existing: Artefact | undefined,
  upload: ArtefactUpload,
): { readonly id: string; readonly kind: ArtefactKind } {
  if (existing && upload.kind !== null && upload.kind !== existing.kind)
    throw new LodgeError(`${existing.id} is a ${existing.kind}; a new version keeps its kind`);
  const target = existing
    ? { id: existing.id, kind: existing.kind }
    : { id: upload.id, kind: upload.kind ?? ArtefactKind.OTHER };
  if (target.kind === ArtefactKind.REVIEW && upload.review === null && !existing)
    throw new Error("a review upload carries what lodge read from it; the caller passed none");
  if (target.kind === ArtefactKind.REVIEW && upload.review === null)
    throw new Conflict(
      `${upload.name} became a review while this upload was read; upload it again`,
    );
  return target;
}
export function artefactSizeProblem(size: number): string | null {
  return size > MAX_ARTEFACT_BYTES
    ? `an artefact version holds at most ${MAX_ARTEFACT_BYTES} bytes (about 5.7 MiB); this one has ${size}`
    : null;
}
export class ProjectArtefacts {
  constructor(
    private readonly port: Artefacts,
    private readonly tasks: Tasks,
    private readonly ids: IdSource,
    private readonly project: string,
    private readonly actor: Actor,
  ) {}
  private async task(id: string): Promise<Task> {
    const task = (await this.tasks.tasks(this.project)).find((t) => t.id === id);
    if (!task) throw new NotFound(`no task named ${id}`);
    return task;
  }
  async add(fields: {
    readonly task: string;
    readonly name: string;
    readonly kind: ArtefactKind | null;
    readonly mediaType: string | null;
    readonly bytes: Uint8Array;
  }): Promise<ArtefactAdded> {
    const { kind, bytes } = fields,
      name = fields.name.normalize("NFC"),
      mediaType = fields.mediaType ?? DEFAULT_MEDIA_TYPE;
    const problem =
      plainNameProblem(name) ??
      (MEDIA_TYPE.test(mediaType)
        ? null
        : "a media type is up to 100 printable characters, such as text/html") ??
      artefactSizeProblem(bytes.length);
    if (problem) throw new LodgeError(problem);
    const task = await this.task(fields.task);
    if (!ownTask(this.actor, task, await this.tasks.creator(this.project, task.id))) {
      const session = this.actor.kind === "agent" ? this.actor.session : null;
      throw new Forbidden(
        `session ${session?.id} uploads only to its task ${session?.task} and the tasks it created under it, not to ${task.id}`,
      );
    }
    const all = await this.port.artefacts(this.project);
    const existing = all.find((a) => a.task === task.id && a.name === name);
    const review =
      (kind ?? existing?.kind) === ArtefactKind.REVIEW
        ? readReview(bytes, this.actor, task.id)
        : null;
    const id = mintUnused(this.ids, "a", new Set(all.map((a) => a.id)));
    const artefact = await this.port.upload(this.project, this.actor, {
      id,
      task: task.id,
      name,
      kind,
      mediaType,
      bytes,
      review,
    });
    const version = artefact.versions.at(-1);
    if (!version) throw new Error(`artefact ${artefact.id} was recorded without a version`);
    if (!review) return { artefact, version, review: null, reading: [] };
    const stored = (await this.port.reviews(this.project, task.id)).find(
      (r) => r.artefact === artefact.id && r.version === version.version,
    );
    return { artefact, version, review: stored ?? null, reading: readingLines(review.findings) };
  }
  async list(task: string | null): Promise<ArtefactListed> {
    if (task === null) return { items: await this.port.artefacts(this.project) };
    await this.task(task);
    return { items: await this.port.artefacts(this.project, task) };
  }
  async show(id: string): Promise<Artefact> {
    const artefact = (await this.port.artefacts(this.project)).find((a) => a.id === id);
    if (!artefact) throw new NotFound(`no artefact named ${id}`);
    return artefact;
  }
  // The latest version when version is null.
  async get(id: string, version: number | null): Promise<ArtefactGot> {
    const artefact = await this.show(id),
      count = artefact.versions.length;
    const wanted = artefact.versions[(version ?? count) - 1];
    const bytes = wanted ? await this.port.bytes(this.project, id, wanted.version) : null;
    if (!wanted || !bytes) throw new NotFound(`${id} has no version ${version}; it has ${count}`);
    return { artefact, version: wanted, bytes };
  }
}
