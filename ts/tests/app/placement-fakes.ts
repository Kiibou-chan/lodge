import {
  type Actor,
  Conflict,
  chainOf,
  NotFound,
  type Placement,
  type Placements,
  type StartsSetting,
  type StartsSettings,
} from "#app";

// Placements in memory; a placement is live until its session is in `ended`.
export class MemoryPlacements implements Placements {
  readonly ended = new Set<string>();
  private readonly rows: { project: string; placement: Placement }[] = [];
  private find(project: string, session: string) {
    return this.rows.find((row) => row.project === project && row.placement.session === session);
  }
  private live(project: string): Placement[] {
    return this.rows
      .filter((row) => row.project === project && !this.ended.has(row.placement.session))
      .map((row) => row.placement);
  }
  private change(project: string, session: string, edit: (p: Placement) => Placement): void {
    const row = this.find(project, session);
    if (!row) throw new NotFound(`no placement for session ${session}`);
    row.placement = edit(row.placement);
  }
  async place(project: string, placement: Placement): Promise<void> {
    if (this.find(project, placement.session))
      throw new Conflict(`session ${placement.session} is already placed`);
    this.rows.push({ project, placement });
  }
  async started(project: string, session: string, mode: string, cloud: string | null) {
    this.change(project, session, (p) => ({ ...p, mode, cloud }));
  }
  async relayedUpTo(project: string, session: string, upTo: number) {
    this.change(project, session, (p) => ({ ...p, relayed: Math.max(p.relayed, upTo) }));
  }
  async ofSession(project: string, session: string) {
    const row = this.find(project, session);
    return row ? { ...row.placement, live: !this.ended.has(session) } : null;
  }
  async ofThread(project: string, thread: string) {
    return this.live(project).find((p) => p.thread === thread) ?? null;
  }
  async liveOn(machine: string) {
    return this.rows
      .filter((row) => row.placement.machine === machine && !this.ended.has(row.placement.session))
      .map(({ project, placement }) => ({ project, placement }));
  }
  async ofCloud(project: string, cloud: string) {
    return this.live(project).find((p) => p.cloud === cloud) ?? null;
  }
  async liveCloud() {
    return this.rows
      .filter((row) => row.placement.kind === "cloud" && !this.ended.has(row.placement.session))
      .map(({ project, placement }) => ({ project, placement }));
  }
  async below(project: string, session: string) {
    const all = this.rows.filter((row) => row.project === project).map((row) => row.placement);
    const found: Placement[] = [];
    let parents = [session];
    while (parents.length > 0) {
      const next = all.filter((p) => p.parent !== null && parents.includes(p.parent));
      found.push(...next);
      parents = next.map((p) => p.session);
    }
    return found.filter((p) => !this.ended.has(p.session));
  }
  async counts(project: string, session: string) {
    const all = this.rows.filter((row) => row.project === project).map((row) => row.placement);
    const { top, members } = chainOf(all, session);
    const live = members.filter((p) => !this.ended.has(p.session));
    return { top, live: live.length, total: members.length };
  }
}
export class MemoryStartsSettings implements StartsSettings {
  private readonly values = new Map<string, StartsSetting>();
  async get(project: string): Promise<StartsSetting> {
    const value = this.values.get(project);
    return value === undefined || value === "at-once" ? "at-once" : "held";
  }
  async set(project: string, value: StartsSetting, _actor: Actor): Promise<void> {
    this.values.set(project, value);
  }
}
