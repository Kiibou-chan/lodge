import {
  type ActEffect,
  type ActHandler,
  type Actor,
  type ActStamp,
  Conflict,
  LodgeError,
  type Settings,
  type Store,
  type Writer,
} from "#app";
import type { ProcessSettings, StoredActRules } from "#core";

// Act rules kept in memory; a stamped write is stamped through the project's store first.
export class MemorySettings implements Settings {
  rules: StoredActRules = {};
  writes: [Writer, StoredActRules][] = [];
  constructor(private readonly store: Store) {}
  async of(_project: string): Promise<ProcessSettings & { readonly seq: number }> {
    return { repository: null, remote: "origin", base: "main", silentAfter: 30, seq: 0 };
  }
  async set(): Promise<ProcessSettings | "already"> {
    throw new Error("process settings are not kept here");
  }
  async acts(_project: string): Promise<StoredActRules> {
    return this.rules;
  }
  async setActs(
    _project: string,
    writer: Writer,
    rules: StoredActRules,
    stamp: ActStamp | null,
  ): Promise<StoredActRules | "already"> {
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
  locked: string | null = null;
  constructor(private readonly store: () => Store) {}
  async check(_project: string, _actor: Actor, payload: unknown): Promise<readonly string[]> {
    const to = (payload as { to?: unknown }).to;
    return typeof to === "string" && to ? [] : ["payload.to: a step name"];
  }
  async apply(
    _project: string,
    actor: Actor,
    payload: unknown,
    stamp: ActStamp,
  ): Promise<ActEffect | "already"> {
    if (this.failing !== null) throw new LodgeError(this.failing);
    const effect = { before: this.position, after: (payload as { to: string }).to };
    if ((await this.store().mark({ ...stamp, effect }, null)) === "already") return "already";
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
