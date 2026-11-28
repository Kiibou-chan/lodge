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

// Placements in memory; a placement is live until its session is in `ended` or runEnded says
// its run has ended.
export class MemoryPlacements implements Placements {
  readonly ended = new Set<string>();
  constructor(private readonly runEnded: (session: string) => boolean = () => false) {}
  private isEnded(session: string): boolean {
    return this.ended.has(session) || this.runEnded(session);
  }
  private readonly rows: { project: string; placement: Placement }[] = [];
  private find(project: string, session: string) {
    return this.rows.find((row) => row.project === project && row.placement.session === session);
  }
  private live(project: string): Placement[] {
    return this.rows
      .filter((row) => row.project === project && !this.isEnded(row.placement.session))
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
    const { session } = placement;
    const twin = this.rows.some((r) => r.project !== project && r.placement.session === session);
    if (twin && !this.isEnded(session))
      throw new Conflict(`session ${session} is live in another project; launch again`);
    this.rows.push({ project, placement });
  }
  async started(project: string, session: string, mode: string, cloud: string | null) {
    const holder = this.live(project).find((p) => cloud !== null && p.cloud === cloud);
    if (holder && holder.session !== session && this.find(project, session))
      throw new Conflict(
        `cloud session ${cloud} is already the cloud ID of session ${holder.session}`,
      );
    this.change(project, session, (p) => ({ ...p, mode, cloud }));
  }
  async relayedUpTo(project: string, session: string, upTo: number) {
    this.change(project, session, (p) => ({ ...p, relayed: Math.max(p.relayed, upTo) }));
  }
  async ofSession(project: string, session: string) {
    const row = this.find(project, session);
    return row ? { ...row.placement, live: !this.isEnded(session) } : null;
  }
  async ofThread(project: string, thread: string) {
    return this.live(project).find((p) => p.thread === thread) ?? null;
  }
  async liveOn(machine: string) {
    return this.rows
      .filter((row) => row.placement.machine === machine && !this.isEnded(row.placement.session))
      .map(({ project, placement }) => ({ project, placement }));
  }
  async ofCloud(project: string, cloud: string) {
    return this.live(project).find((p) => p.cloud === cloud) ?? null;
  }
  async liveCloud() {
    return this.rows
      .filter((row) => row.placement.kind === "cloud" && !this.isEnded(row.placement.session))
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
    return found.filter((p) => !this.isEnded(p.session));
  }
  async onMachine(machine: string, session: string) {
    const row = this.rows.find(
      (r) => r.placement.machine === machine && r.placement.session === session,
    );
    return row
      ? { project: row.project, placement: { ...row.placement, live: !this.isEnded(session) } }
      : null;
  }
  async counts(project: string, session: string) {
    const all = this.rows.filter((row) => row.project === project).map((row) => row.placement);
    const { top, members } = chainOf(all, session);
    const live = members.filter((p) => !this.isEnded(p.session));
    const sessions = members.map((p) => p.session);
    return { top, live: live.length, total: members.length, members: sessions };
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
