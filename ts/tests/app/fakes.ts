import {
  type ActHistory,
  type ActStamp,
  type Clock,
  CommitOutcome,
  type Committed,
  Conflict,
  committed,
  type Gate,
  gate,
  type Held,
  type HeldDraft,
  type IdSource,
  LodgeError,
  type Machine,
  type MachineAccounts,
  type MachineKeys,
  NotFound,
  type Now,
  PublishOutcome,
  type Store,
  stampOf,
  type WorkItem,
  type WorkThreadRow,
  type WorkThreadWrite,
} from "#app";
import {
  type Area,
  ATTACHMENTS,
  compareStamps,
  type Decision,
  instant,
  type SpecEntry,
  type Tree,
  tree,
} from "#core";
import { filesOf } from "../core/builders.ts";

export const START: Now = { epochMs: instant("2026-10-29T09:30:00+01:00"), offsetMinutes: 60 };

// movesAfterRead and rejectNext land another session’s change before publication.
export class MemoryStore implements Store {
  files: Map<string, string>;
  published: Map<string, string>;
  staged: boolean;
  people: ReadonlySet<string>;
  rev = 0;
  declined: [number, string][] = [];
  private holds = new Map<number, Held>();
  commits: [readonly string[], string][] = [];
  commitResult: Committed = committed({ outcome: CommitOutcome.COMMITTED });
  stamp: string | null = "fetched 2026-10-29T08:00:00+00:00";
  publishes: [Map<string, string>, string][] = [];
  attempts = 0;
  gateFor: Gate | null = null;
  private moves: ReadonlyMap<string, string>[] = [];
  private rejections: ReadonlyMap<string, string>[] = [];

  constructor(
    items: (Area | Decision | SpecEntry)[] = [],
    options: { staged?: boolean; people?: ReadonlySet<string> } = {},
  ) {
    this.people = options.people ?? new Set(["author"]);
    this.files = filesOf(...items);
    this.published = new Map(this.files);
    this.staged = options.staged ?? false;
  }
  workItems = new Map<string, string>();
  askedFor: string[] = [];
  workThreadTexts = new Map<string, string>();
  workPublishes: [string, string, string][] = [];
  async workItem(id: string): Promise<WorkItem | null> {
    this.askedFor.push(id);
    const title = this.workItems.get(id);
    return title === undefined ? null : { id, title, parent: null, creator: null, step: null };
  }
  workAbout = new Map<string, string>();
  async workThreads(about?: string): Promise<readonly WorkThreadRow[]> {
    return [...this.workThreadTexts]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([id, text]) => ({
        id,
        about: this.workAbout.get(id) ?? "",
        text,
        seq: 0,
        cursors: [],
        writers: [],
        session: null,
        options: null,
      }))
      .filter((row) => about === undefined || row.about === about);
  }
  async publishWorkThread(
    { id, about, base, text }: WorkThreadWrite,
    message: string,
    approves: number | null = null,
    stamp?: ActStamp,
  ): Promise<PublishOutcome> {
    if ((this.workThreadTexts.get(id) ?? null) !== base) return PublishOutcome.REJECTED;
    if (approves !== null && !this.holds.delete(approves)) return PublishOutcome.REJECTED;
    if (stamp && (await this.mark(stamp, null)) === "already") return PublishOutcome.ALREADY;
    this.workThreadTexts.set(id, text);
    this.workAbout.set(id, about);
    this.workPublishes.push([id, about, message]);
    return PublishOutcome.PUBLISHED;
  }
  async hold(draft: HeldDraft): Promise<number> {
    const seq = ++this.rev;
    this.holds.set(seq, structuredClone({ ...draft, seq, at: stampOf(START), state: "open" }));
    return seq;
  }
  async held(): Promise<readonly Held[]> {
    return structuredClone(
      [...this.holds.values()].filter((h) => h.state === "open" || h.state === "flagged"),
    );
  }
  reasons: [number, string | null][] = [];
  async mark(stamp: ActStamp, reason: string | null): Promise<"done" | "already"> {
    const found = this.holds.get(stamp.seq);
    if (found?.state !== stamp.from) return "already";
    this.reasons.push([stamp.seq, reason]);
    const after = {
      "act-applied": "flagged",
      "act-approved": "approved",
      "act-declined": "declined",
      "act-reversed": "reversed",
    } as const;
    const effect = stamp.effect === undefined ? {} : { effect: stamp.effect };
    this.holds.set(stamp.seq, { ...found, ...effect, state: after[stamp.event] });
    const at = stampOf(START);
    if (stamp.event === "act-applied") this.applied.set(stamp.seq, at);
    else this.settled.set(stamp.seq, { at, by: stamp.by });
    return "done";
  }
  private applied = new Map<number, string>();
  private settled = new Map<number, { readonly at: string; readonly by: ActStamp["by"] }>();
  async actHistory(): Promise<readonly ActHistory[]> {
    return [...this.holds.values()].flatMap((h) =>
      h.kind === "act"
        ? [
            {
              seq: h.seq,
              act: h.act,
              person: h.person,
              state: h.state,
              held: h.at,
              applied: this.applied.get(h.seq) ?? null,
              settled: this.settled.get(h.seq) ?? null,
            },
          ]
        : [],
    );
  }
  async decline(seq: number, reason: string): Promise<void> {
    if (this.holds.get(seq)?.kind === "act")
      throw new LodgeError(`${seq} is an act, settled by its own events; nothing was written`);
    if (!this.holds.delete(seq)) throw new NotFound(`nothing is held under number ${seq}`);
    this.declined.push([seq, reason]);
    this.rev += 1;
  }
  async commit(paths: readonly string[], message: string): Promise<Committed> {
    this.commits.push([[...paths], message]);
    return this.commitResult;
  }
  async trees(): Promise<readonly [Tree, Tree]> {
    const current = tree({
      rev: String(this.rev),
      files: new Map(this.files),
      people: this.people,
    });
    const published = this.staged
      ? tree({ rev: String(this.rev), files: new Map(this.published), people: this.people })
      : current;
    const move = this.moves.shift();
    if (move !== undefined) this.land(move);
    return [current, published];
  }
  async attachmentTexts(): Promise<ReadonlyMap<string, string>> {
    return new Map([...this.files].filter(([path]) => path.startsWith(ATTACHMENTS)));
  }
  async freshness(): Promise<string | null> {
    return this.stamp;
  }
  async gate(current: Tree): Promise<Gate> {
    if (this.gateFor !== null) return this.gateFor;
    const published = this.staged
      ? tree({ rev: String(this.rev), files: new Map(this.published), people: this.people })
      : current;
    return gate({ published, checked: [["", current]] });
  }
  async publish(
    base: Tree,
    writes: ReadonlyMap<string, string>,
    message: string,
    approves: number | null = null,
    stamp?: ActStamp,
  ): Promise<PublishOutcome> {
    this.attempts += 1;
    const rejection = this.rejections.shift();
    if (rejection !== undefined) {
      this.land(rejection);
      return PublishOutcome.REJECTED;
    }
    if (base.rev !== String(this.rev)) return PublishOutcome.REJECTED;
    if (approves !== null && !this.holds.has(approves)) return PublishOutcome.REJECTED;
    if (stamp && (await this.mark(stamp, null)) === "already") return PublishOutcome.ALREADY;
    this.publishes.push([new Map(writes), message]);
    this.land(writes);
    if (approves !== null) {
      this.holds.delete(approves);
      this.rev += 1;
    }
    return this.staged ? PublishOutcome.STAGED : PublishOutcome.PUBLISHED;
  }
  movesAfterRead(change: ReadonlyMap<string, string>): void {
    this.moves.push(change);
  }
  rejectNext(...changes: ReadonlyMap<string, string>[]): void {
    this.rejections.push(...changes);
  }
  private land(change: ReadonlyMap<string, string>): void {
    for (const [path, text] of change) this.files.set(path, text);
    this.rev += 1;
    if (!this.staged) this.published = new Map(this.files);
  }
}
export class FixedClock implements Clock {
  calls = 0;
  slept: number[] = [];
  constructor(
    public start: Now = START,
    public stepMs = 0,
  ) {}
  now(): Now {
    this.calls += 1;
    return { ...this.start, epochMs: this.start.epochMs + this.stepMs * (this.calls - 1) };
  }
  async sleep(seconds: number): Promise<void> {
    this.slept.push(seconds);
    this.start = { ...this.start, epochMs: this.start.epochMs + seconds * 1000 };
  }
}
export class CountingIds implements IdSource {
  draws = 0;
  next: number;
  constructor(
    first = 1,
    public step = 1,
  ) {
    this.next = first;
  }
  entropy(): Uint8Array {
    this.draws += 1;
    const value = this.next;
    this.next += this.step;
    if (!Number.isInteger(value) || value < 0 || value > 255)
      throw new RangeError("byte must be in range(0, 256)");
    return new Uint8Array(6).fill(value);
  }
}
export class MemoryMachines implements MachineAccounts {
  codes: { hash: string; label: string; expires: string }[] = [];
  added: { machine: Machine; keys: MachineKeys }[] = [];
  constructor(public person: string | null = "author") {}
  async setup() {
    return this.person === null
      ? null
      : { origin: "https://lodge.example", person: this.person, at: "2026-10-29T09:30:00+01:00" };
  }
  async issueMachineCode(hash: string, label: string, expires: string): Promise<void> {
    this.codes.push({ hash, label, expires });
  }
  taken = new Set<string>();
  async spendMachineCode(
    hash: string,
    now: string,
    make: (label: string) => { readonly machine: Machine; readonly keys: MachineKeys },
  ): Promise<Machine | null> {
    const newest = this.codes.at(-1);
    if (!newest || newest.hash !== hash || compareStamps(now, newest.expires) >= 0) return null;
    const made = make(newest.label);
    if (this.taken.has(made.machine.id))
      throw new Conflict(`a machine already exists under ID ${made.machine.id}`);
    this.codes = [];
    this.added.push(made);
    return made.machine;
  }
}
