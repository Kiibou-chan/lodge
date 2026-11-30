import {
  type Actor,
  type Artefact,
  type Artefacts,
  type ArtefactUpload,
  actorText,
  Conflict,
  NotFound,
  type StoredReview,
  type TaskPlace,
  uploadTarget,
} from "#app";

export class MemoryArtefacts implements Artefacts {
  readonly uploads: { project: string; actor: string; upload: ArtefactUpload }[] = [];
  private readonly held = new Map<string, Artefact[]>();
  private readonly stored = new Map<string, Uint8Array>();
  private readonly read: (StoredReview & { readonly project: string; readonly task: string })[] =
    [];
  constructor(
    private readonly projects: readonly string[] = ["work"],
    private readonly place: (project: string, task: string) => TaskPlace | null = () => null,
  ) {}
  private of(project: string): Artefact[] {
    if (!this.projects.includes(project)) throw new NotFound(`no project named ${project}`);
    const artefacts = this.held.get(project) ?? [];
    this.held.set(project, artefacts);
    return artefacts;
  }
  async artefacts(project: string, task?: string): Promise<readonly Artefact[]> {
    return this.of(project).filter((a) => task === undefined || a.task === task);
  }
  async upload(project: string, actor: Actor, upload: ArtefactUpload): Promise<Artefact> {
    const artefacts = this.of(project);
    const existing = artefacts.find((a) => a.task === upload.task && a.name === upload.name);
    if (!existing && artefacts.some((a) => a.id === upload.id))
      throw new Conflict(`an artefact already exists under ID ${upload.id}`);
    const { id, kind } = uploadTarget(existing, upload);
    const version = {
      version: (existing?.versions.length ?? 0) + 1,
      size: upload.bytes.length,
      sha256: `sha256 of ${upload.bytes.length} bytes`,
      mediaType: upload.mediaType,
      by: actorText(actor),
      at: "2026-10-29T09:30:00+01:00",
      seq: this.uploads.length + 1,
    };
    const after: Artefact = existing
      ? { ...existing, versions: [...existing.versions, version] }
      : { id, task: upload.task, name: upload.name, kind, versions: [version] };
    if (existing) artefacts[artefacts.indexOf(existing)] = after;
    else artefacts.push(after);
    this.stored.set(`${project} ${id} ${version.version}`, upload.bytes.slice());
    this.uploads.push({ project, actor: actorText(actor), upload });
    if (upload.review && kind === "review") {
      const place = this.place(project, upload.task);
      this.read.push({
        project,
        task: upload.task,
        artefact: id,
        version: version.version,
        seq: version.seq,
        ...upload.review,
        step: place?.step ?? null,
        entry: place?.entry ?? null,
        placeSeq: place?.seq ?? null,
      });
    }
    return after;
  }
  async bytes(project: string, id: string, version: number): Promise<Uint8Array | null> {
    this.of(project);
    return this.stored.get(`${project} ${id} ${version}`) ?? null;
  }
  async reviews(project: string, task: string): Promise<readonly StoredReview[]> {
    this.of(project);
    return this.read
      .filter((r) => r.project === project && r.task === task)
      .map(({ project: _p, task: _t, ...review }) => review);
  }
}
