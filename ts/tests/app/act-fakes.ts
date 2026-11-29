import {
  type ActEffect,
  type ActHandler,
  type Actor,
  type ActRequest,
  type ActStamp,
  agent,
  Conflict,
  type Lodge,
  LodgeError,
  person,
  rulesChange,
  type Settings,
  type Store,
  type Writer,
} from "#app";
import type { ProcessSettings, StoredActRules } from "#core";
import { CountingIds, FixedClock, MemoryStore } from "./fakes.ts";
import { wired } from "./support.ts";

// Act rules kept in memory; a stamped write is stamped through the project's store first.
export class MemorySettings implements Settings {
  rules: StoredActRules = {};
  writes: [Writer, StoredActRules][] = [];
  constructor(private readonly store: Store) {}
  private current: ProcessSettings & { readonly seq: number } = {
    repository: null,
    remote: "origin",
    base: "main",
    silentAfter: 30,
    seq: 0,
  };
  async of(_project: string): Promise<ProcessSettings & { readonly seq: number }> {
    return this.current;
  }
  async set(
    _project: string,
    _writer: Writer,
    settings: ProcessSettings,
    _withdrawFrom: number | null,
    stamp: ActStamp | null,
    read?: ProcessSettings,
  ): Promise<(ProcessSettings & { readonly seq: number }) | "already"> {
    const keys = ["repository", "remote", "base", "silentAfter"] as const;
    if (read && keys.some((key) => this.current[key] !== read[key]))
      throw new Conflict("the settings changed meanwhile; nothing was written");
    const seq = this.current.seq + 1;
    const enriched =
      stamp?.effect === undefined
        ? stamp
        : {
            ...stamp,
            effect: {
              ...stamp.effect,
              after: { ...(stamp.effect.after as Record<string, unknown>), settingsVersion: seq },
            },
          };
    if (enriched && (await this.store.mark(enriched, null)) === "already") return "already";
    this.current = { ...settings, seq };
    return this.current;
  }
  // The rules the next acts() answers, as a read made before another writer's change.
  stale: StoredActRules | null = null;
  async acts(_project: string): Promise<StoredActRules> {
    const read = this.stale ?? this.rules;
    this.stale = null;
    return read;
  }
  async setActs(
    _project: string,
    writer: Writer,
    read: StoredActRules,
    rules: StoredActRules,
    stamp: ActStamp | null,
  ): Promise<StoredActRules | "already"> {
    if (JSON.stringify(read) !== JSON.stringify(this.rules))
      throw new Conflict("the act rules changed meanwhile; nothing was written");
    if (stamp !== null && (await this.store.mark(stamp, null)) === "already") return "already";
    this.rules = rules;
    this.writes.push([writer, rules]);
    return rules;
  }
}
// A task-scoped act moving one position in memory, through the store's stamp.
export class MovingHandler implements ActHandler {
  readonly scope = "task";
  position = "build";
  applied: Actor[] = [];
  reversed: [Actor, string][] = [];
  failing: string | null = null;
  // Thrown after the stamp's write, as a LodgeError.
  failingAfter: string | null = null;
  // Thrown before any write, as a plain Error.
  crashing: string | null = null;
  refusing: string | null = null;
  locked: string | null = null;
  constructor(private readonly store: () => Store) {}
  async check(_project: string, _actor: Actor, payload: unknown): Promise<readonly string[]> {
    const to = (payload as { to?: unknown }).to;
    if (this.refusing !== null) return [this.refusing];
    return typeof to === "string" && to ? [] : ["payload.to: a step name"];
  }
  async apply(
    _project: string,
    actor: Actor,
    payload: unknown,
    stamp: ActStamp,
  ): Promise<ActEffect | "already"> {
    if (this.failing !== null) throw new LodgeError(this.failing);
    if (this.crashing !== null) throw new Error(this.crashing);
    const effect = { before: this.position, after: (payload as { to: string }).to };
    if ((await this.store().mark({ ...stamp, effect }, null)) === "already") return "already";
    if (this.failingAfter !== null) {
      this.position = effect.after;
      throw new LodgeError(this.failingAfter);
    }
    this.position = effect.after;
    this.applied.push(actor);
    return effect;
  }
  async reversible(_project: string, _effect: ActEffect): Promise<string | null> {
    return this.locked;
  }
  async reverse(
    _project: string,
    actor: Actor,
    effect: ActEffect,
    reason: string,
    stamp: ActStamp,
  ): Promise<"done" | "already"> {
    if (this.position !== effect.after) throw new Conflict(`the position is ${this.position} now`);
    if ((await this.store().mark(stamp, reason)) === "already") return "already";
    this.position = effect.before as string;
    this.reversed.push([actor, reason]);
    return "done";
  }
}
export const OWN = "k-aaaaaa";
export const OTHER = "k-bbbbbb";
export const BUILDER = agent("builder", { id: "r-aaaaaa", task: OWN });
// A store holding two tasks and the member ada, with go and rules-change handled.
export function actSetup(actor: Actor = BUILDER, members = ["ada"]) {
  const store = new MemoryStore([], { people: new Set(members) });
  store.workItems.set(OWN, "Build the page");
  store.workItems.set(OTHER, "Write the guide");
  const clock = new FixedClock(),
    ids = new CountingIds();
  const go = new MovingHandler(() => store);
  const settings = new MemorySettings(store);
  const as = (who: Actor = actor): Lodge => wired(store, clock, ids, who);
  const handlers = { go, "rules-change": rulesChange(settings) };
  const ports = { handlers, settings, members: new Set(members), token: null };
  return { store, go, settings, as, ports, ada: as(person("ada")) };
}
export function actRequest(over: Partial<ActRequest> = {}): ActRequest {
  return {
    project: "work",
    act: "go",
    person: "ada",
    task: OWN,
    words: "Go on with the review.",
    where: "chat",
    when: null,
    payload: { to: "review" },
    ...over,
  };
}
