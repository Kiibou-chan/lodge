import type { CheckResult, CoreSettings, Filters, Raises, SpecArea } from "#core";
import {
  type ActPorts,
  type ActRequest,
  type HeldCount,
  heldCounts,
  type Relayed,
  relayAct,
} from "./acts.ts";
import * as confirmations from "./confirm.ts";
import * as holds from "./held.ts";
import { messageHandler } from "./message-act.ts";
import type { Actor, Clock, Held, IdSource, Store } from "./ports.ts";
import * as reads from "./reads.ts";
import type {
  Added,
  Approved,
  Behind,
  Listed,
  Read,
  Shown,
  ThreadList,
  ThreadShown,
  ThreadsWaiting,
  Written,
} from "./results.ts";
import { askAsSession, type SessionMessages, sessionMessages } from "./session-questions.ts";
import type { Wiring } from "./state.ts";
import * as threads from "./threads.ts";
import { waitingOf } from "./waiting-across.ts";
import type { WaitingItem } from "./waiting-model.ts";
import type { ActHandler, ActHandlers } from "./workflow-ports.ts";
import { type AddOptions, add, mint } from "./writes.ts";

export class Lodge {
  private wiring: Wiring;
  private readonly messageAct: ActHandler;
  constructor(
    store: Store,
    clock: Clock,
    ids: IdSource,
    settings: CoreSettings,
    actor: Actor,
    published?: (thread: string) => Promise<void>,
  ) {
    this.messageAct = messageHandler(
      (_project, writer) => new Lodge(store, clock, ids, settings, writer, published),
    );
    const acts = { message: this.messageAct };
    this.wiring = { store, clock, ids, settings, actor, acts, ...(published ? { published } : {}) };
  }
  // This lodge, calling published with a work-item thread's ID after each message it publishes there.
  notifying(published: (thread: string) => Promise<void>): Lodge {
    const { store, clock, ids, settings, actor, acts, relay } = this.wiring;
    const lodge = new Lodge(store, clock, ids, settings, actor, published);
    if (relay) lodge.relaying(relay.project, relay.ports);
    return acts === undefined
      ? lodge
      : lodge.acting({
          ...acts,
          ...(acts.message === this.messageAct ? { message: lodge.messageAct } : {}),
        });
  }
  // This lodge, its waiting list from now on asking acts whether a flagged act can be reversed.
  acting(acts: ActHandlers): this {
    this.wiring = { ...this.wiring, acts };
    return this;
  }
  relaying(project: string, ports: ActPorts): this {
    this.wiring = { ...this.wiring, relay: { project, ports } };
    return this;
  }
  writeActMessage(
    ref: string,
    raises: Raises | null,
    by: string,
    text: string,
    options: threads.WriteMessageOptions,
  ): Promise<Written> {
    return threads.writeMessage(this.wiring, ref, raises, by, text, options);
  }
  async held(): Promise<readonly Held[]> {
    return holds.held(this.wiring);
  }
  async approve(seq: number, handlers: ActHandlers): Promise<Approved> {
    return holds.approve(this.wiring, seq, handlers);
  }
  async decline(seq: number, reason: string, handlers: ActHandlers): Promise<void> {
    return holds.decline(this.wiring, seq, reason, handlers);
  }
  async relay(ports: ActPorts, request: ActRequest): Promise<Relayed> {
    return relayAct(this.wiring, ports, request);
  }
  async heldCounts(): Promise<readonly HeldCount[]> {
    return heldCounts(this.wiring);
  }
  async mint(prefix: "d" | "s"): Promise<string> {
    return mint(this.wiring, prefix);
  }
  async add(
    drafts: readonly (readonly [string, string])[],
    options: AddOptions = {},
  ): Promise<Added> {
    return add(this.wiring, drafts, options);
  }
  async search(query: string, filters: Filters, { limit = 20 } = {}): Promise<Listed> {
    return reads.searchRecords(this.wiring, query, filters, limit);
  }
  async show(ref: string, { reasoning = false, provenance = false } = {}): Promise<Shown> {
    return reads.show(this.wiring, ref, reasoning, provenance);
  }
  async waitingAll(): Promise<readonly [Listed, ThreadsWaiting]> {
    return reads.waitingAll(this.wiring);
  }
  async waitingFor(project: string, person: string): Promise<readonly WaitingItem[]> {
    return waitingOf(this.wiring, project, person);
  }
  async timeline({ limit = 50 } = {}): Promise<Listed> {
    return reads.timeline(this.wiring, limit);
  }
  async spec({
    area = null,
  }: {
    area?: string | null;
  } = {}): Promise<readonly [string, Read, readonly SpecArea[]]> {
    return reads.spec(this.wiring, area);
  }
  async problems(): Promise<readonly [CheckResult, Read]> {
    return this.check(false);
  }
  async check(gate: boolean): Promise<readonly [CheckResult, Read]> {
    return reads.check(this.wiring, gate);
  }
  async draft(ref: string): Promise<string> {
    return reads.draft(this.wiring, ref);
  }
  async ask(
    ref: string,
    raises: Raises,
    by: string,
    text: string,
    options: threads.MessageOptions = {},
  ): Promise<Written> {
    return threads.writeMessage(this.wiring, ref, raises, by, text, {
      where: options.where ?? null,
      when: options.when ?? null,
      commit: options.commit ?? false,
    });
  }
  async reply(
    thread: string,
    by: string,
    text: string,
    options: threads.MessageOptions = {},
  ): Promise<Written> {
    return threads.writeMessage(this.wiring, thread, null, by, text, {
      where: options.where ?? null,
      when: options.when ?? null,
      commit: options.commit ?? false,
    });
  }
  async close(
    thread: string,
    by: string,
    { text = null, ...options }: threads.MessageOptions & { text?: string | null } = {},
  ): Promise<Written> {
    return threads.writeMessage(this.wiring, thread, null, by, text ?? "", {
      ...options,
      close: true,
    });
  }
  async sessionAsk(by: string, text: string, options: readonly string[]): Promise<Written> {
    return askAsSession(this.wiring, by, text, options);
  }
  async sessionMessages(after: number): Promise<SessionMessages> {
    return sessionMessages(this.wiring, after);
  }
  async threads(): Promise<ThreadList> {
    return threads.listOpen(this.wiring);
  }
  async thread(ref: string): Promise<ThreadShown> {
    return threads.show(this.wiring, ref);
  }
  async threadsWaiting(): Promise<ThreadsWaiting> {
    return threads.waiting(this.wiring);
  }
  async confirm(
    ids: readonly string[],
    words: string,
    { area = null, commit = false }: { area?: string | null; commit?: boolean } = {},
  ): Promise<Written> {
    return confirmations.confirmDecisions(this.wiring, ids, words, area, commit);
  }
  async behindArea(name: string): Promise<readonly Behind[]> {
    return confirmations.behindArea(this.wiring, name);
  }
}
