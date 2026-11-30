import {
  type CheckResult,
  cleanText,
  type Message,
  Raises,
  strip,
  type Thread,
  workItemKind,
} from "#core";
import type { ActEffect, ActStamp } from "./act-model.ts";
import { relayAct } from "./acts.ts";
import { LodgeError } from "./errors.ts";
import { type Actor, actorText, type Now } from "./ports.ts";
import { AddOutcome, type ThreadShown, type Written, written } from "./results.ts";
import type { Wiring } from "./state.ts";
import { minuteOf, stampOf } from "./time.ts";
import { taskOf } from "./work-threads.ts";
import type { ActHandler } from "./workflow-ports.ts";

export interface MessageOptions {
  readonly where?: string | null;
  readonly when?: string | null;
  readonly commit?: boolean;
}
export interface WriteMessageOptions extends MessageOptions {
  readonly stamp?: ActStamp;
  readonly expectedTask?: string | null;
  readonly forPerson?: string;
  readonly dryRun?: boolean;
  readonly settle?: boolean;
  readonly close?: boolean;
  readonly options?: readonly string[] | null;
}
interface MessageWriter {
  writeActMessage(
    ref: string,
    raises: Raises | null,
    by: string,
    text: string,
    options: WriteMessageOptions,
  ): Promise<Written>;
  thread(ref: string): Promise<ThreadShown>;
}
type Context = {
  readonly person: string;
  readonly words?: string;
  readonly where?: string;
  readonly when?: string | null;
  readonly task?: string | null;
};
interface Payload {
  ref: string;
  raises: Raises | null;
  text: string;
  where: string;
  when: string | null;
}
function payload(raw: unknown, context?: Context): Payload {
  if (raw === null || typeof raw !== "object") throw new LodgeError("message payload needs a ref");
  const p = raw as Record<string, unknown>;
  if (typeof p["ref"] !== "string") throw new LodgeError("message payload needs a ref");
  if (
    p["raises"] !== undefined &&
    p["raises"] !== null &&
    !Object.values(Raises).includes(p["raises"] as Raises)
  )
    throw new LodgeError("message raises must be doubt or question");
  if (p["close"] === true)
    throw new LodgeError("close in a person's name uses the held close operation");
  const text = p["text"] ?? context?.words,
    where = p["where"] ?? context?.where;
  if (typeof text !== "string" || typeof where !== "string")
    throw new LodgeError("message needs text and where");
  const when = p["when"] ?? context?.when ?? null;
  if (when !== null && typeof when !== "string") throw new LodgeError("message when must be text");
  return {
    ref: p["ref"],
    raises: (p["raises"] as Raises | null) ?? null,
    text,
    where,
    when,
  };
}
// A message's effect identifies the original message, never a rewrite of its attribution.
interface MessageEffect {
  thread: string;
  number: number;
  role: string;
  person: string;
}
export function messageHandler(
  lodgeFor: (project: string, actor: Actor) => MessageWriter | Promise<MessageWriter>,
): ActHandler {
  const settle = async (
    project: string,
    actor: Actor,
    effect: ActEffect,
    stamp: ActStamp,
    reason?: string,
  ) => {
    const e = effect.after as MessageEffect;
    const text =
      reason === undefined
        ? `I confirm message ${e.number}, written for me by ${e.role}.`
        : `Message ${e.number}, written for me by ${e.role}, is withdrawn: ${reason} Sessions that read it are not undone.`;
    const result = await (await lodgeFor(project, actor)).writeActMessage(
      e.thread,
      null,
      e.person,
      text,
      { where: "held list", stamp, settle: true, forPerson: e.person },
    );
    if (!result.check.ok)
      throw new LodgeError(result.check.problems.map((p) => p.message).join("; "));
    return result.outcome === AddOutcome.UNCHANGED ? ("already" as const) : ("done" as const);
  };
  return {
    scope: "task",
    async check(project, actor, raw, context) {
      try {
        const p = payload(raw, context);
        const result = await (await lodgeFor(project, actor)).writeActMessage(
          p.ref,
          p.raises,
          context?.person ?? "",
          p.text,
          {
            ...p,
            dryRun: true,
            expectedTask: context?.task ?? null,
            forPerson: context?.person ?? "",
          },
        );
        return result.check.problems.map((p) => p.message);
      } catch (error) {
        if (!(error instanceof LodgeError)) throw error;
        return [error.message];
      }
    },
    async apply(project, actor, raw, stamp, context) {
      const p = payload(raw, context);
      const result = await (await lodgeFor(project, actor)).writeActMessage(
        p.ref,
        p.raises,
        context?.person ?? "",
        p.text,
        { ...p, stamp, expectedTask: context?.task ?? null, forPerson: context?.person ?? "" },
      );
      if (result.outcome === AddOutcome.UNCHANGED) return "already";
      if (!result.check.ok)
        throw new LodgeError(result.check.problems.map((p) => p.message).join("; "));
      const thread = (await (await lodgeFor(project, actor)).thread(result.ids[0] as string))
        .thread;
      return {
        before: null,
        after: {
          thread: thread.id,
          number: thread.messages.length,
          role: actor.kind === "agent" ? (actor.role ?? "agent") : actor.name,
          person: context?.person ?? "",
        },
      };
    },
    confirm: (project, actor, effect, stamp) => settle(project, actor, effect, stamp),
    async reversible() {
      return null;
    },
    reverse: (project, actor, effect, reason, stamp) =>
      settle(project, actor, effect, stamp, reason),
  };
}

export function message(
  now: Now,
  people: ReadonlySet<string>,
  by: string,
  text: string,
  where: string | null,
  when: string | null,
  close: boolean,
): Message {
  text = cleanText(text);
  if (!text && !close) throw new LodgeError("the message is empty");
  if (!strip(by)) throw new LodgeError("by needs a non-empty role");
  if (!people.has(by) && by.toLowerCase().includes("author"))
    throw new LodgeError(
      people.has("author")
        ? "write author exactly, or use your own role"
        : "name a person of the project exactly, or use your own role",
    );
  let stamp: string;
  if (people.has(by)) {
    if (where === null || !strip(where))
      throw new LodgeError(
        by === "author"
          ? "a message by author needs where, the place of the author's words"
          : `a message by ${by} needs where, the place of ${by}'s words`,
      );
    stamp = when ?? minuteOf(now);
  } else {
    if (where !== null || when !== null)
      throw new LodgeError(
        people.has("author")
          ? "where and when are for messages by author"
          : "where and when are for messages by a person",
      );
    stamp = stampOf(now);
  }
  return { by, when: stamp, text, where };
}

// Ask and reply relay through the same act path; a close keeps its earlier held form.
export async function relayMessage(
  w: Wiring,
  thread: Thread,
  msg: Message,
  raises: Raises | null,
  close: boolean,
  check: CheckResult,
  people: ReadonlySet<string>,
): Promise<Written> {
  const by = msg.by;
  if (close) {
    const held = await w.store.hold({
      kind: "message",
      person: by,
      by: actorText(w.actor),
      operation: "close",
      ref: thread.id,
      raises: null,
      text: msg.text || null,
      where: msg.where as string,
      when: msg.when,
    });
    return written({
      ids: [thread.id],
      outcome: AddOutcome.HELD,
      check,
      about: thread.about,
      awaits: by,
      held,
    });
  }
  const relay = w.relay ?? {
    project: "",
    ports: {
      handlers: w.acts ?? {},
      settings: { acts: async () => ({}) },
      members: people,
      token: null,
    },
  };
  const task = workItemKind(thread.about) === null ? null : await taskOf(w.store, thread.about);
  const result = await relayAct(w, relay.ports, {
    project: relay.project,
    act: "message",
    person: by,
    task,
    words: msg.text,
    where: msg.where as string,
    when: msg.when,
    payload: {
      ref: raises === null ? thread.id : thread.about,
      raises,
      text: msg.text,
      where: msg.where,
      when: msg.when,
    },
  });
  if (result.problems.length) throw new LodgeError(result.problems.join("; "));
  const row = (await w.store.held()).find((h) => h.seq === result.seq);
  const effect = row?.kind === "act" ? (row.effect?.after as MessageEffect | undefined) : undefined;
  return written({
    ids: [effect?.thread ?? thread.id],
    outcome: result.state === "flagged" ? AddOutcome.PUBLISHED : AddOutcome.HELD,
    check,
    about: thread.about,
    awaits: by,
    held: result.seq,
  });
}
