import {
  appended,
  checkChange,
  checkResult,
  isLodgeName,
  level1,
  load,
  newestLast,
  Raises,
  type Thread,
  ThreadState,
  threadPath,
  tree,
  ValueError,
  workItemKind,
  writeThread,
} from "#core";
import { Conflict, Forbidden, LodgeError, NotFound } from "./errors.ts";
import { message, relayMessage, type WriteMessageOptions } from "./message-act.ts";
import { PublishOutcome } from "./ports.ts";
import {
  AddOutcome,
  type ThreadList,
  type ThreadShown,
  type ThreadsWaiting,
  type Written,
  written,
} from "./results.ts";
import { notFound, readChecked, readState, type Wiring } from "./state.ts";
import { stampOf } from "./time.ts";
import * as works from "./work-threads.ts";
import { mintUnused } from "./writes.ts";

function find(state: works.WithWork, ref: string): Thread {
  const id = ref.toLowerCase(),
    thread = state.snapshot.threads.get(id) ?? state.work.threads.get(id);
  if (!thread) throw notFound(state, `thread named ${ref}`, ref);
  return thread;
}

export type { MessageOptions, WriteMessageOptions } from "./message-act.ts";
export async function writeMessage(
  w: Wiring,
  ref: string,
  raises: Raises | null,
  by: string,
  text: string,
  {
    where = null,
    when = null,
    commit = false,
    close = false,
    options = null,
    stamp,
    expectedTask,
    forPerson,
    dryRun = false,
    settle = false,
  }: WriteMessageOptions = {},
  approves: number | null = null,
): Promise<Written> {
  for (let i = 0; i < 3; i++) {
    const state = await works.withWork(w.store, await readState(w.store)),
      now = w.clock.now(),
      people = new Set([
        ...state.snapshot.people,
        ...(forPerson === undefined ? [] : [forPerson]),
        ...(w.actor.kind === "agent" && w.relay?.ports.members.has(by) ? [by] : []),
      ]),
      original = message(now, people, by, text, where, when, close),
      role = w.actor.kind === "agent" ? (w.actor.role ?? "agent") : by,
      agentBy =
        people.has(role) || w.relay?.ports.members.has(role) || isLodgeName(role)
          ? `agent ${role}`
          : role,
      msg =
        people.has(by) && w.actor.kind === "agent"
          ? {
              ...message(now, people, agentBy, text, null, null, close),
              where: original.where,
              for: forPerson ?? by,
            }
          : people.has(by) && !state.snapshot.people.has(by)
            ? { ...original, when: stampOf(now) }
            : original,
      s = state.snapshot;
    let thread: Thread, description: string;
    if (raises !== null) {
      const about = await works.subjectOf(w.store, state, ref),
        id = mintUnused(
          w.ids,
          "q",
          new Set([
            ...s.decisions.keys(),
            ...s.entries.keys(),
            ...s.threads.keys(),
            ...state.work.threads.keys(),
          ]),
        );
      thread = {
        kind: "thread",
        id,
        about,
        raises,
        state: ThreadState.OPEN,
        opened: stampOf(now),
        messages: [msg],
      };
      description = `${raises === Raises.DOUBT ? "doubt raised" : "question asked"} by ${by}`;
    } else {
      thread = find(state, ref);
      if (!settle && thread.state === ThreadState.CLOSED)
        throw new LodgeError(`${thread.id} is closed`);
      thread = settle
        ? { ...thread, messages: [...thread.messages, msg] }
        : appended(thread, msg, close);
      description = close ? `closed by ${by}` : `${by} reply`;
    }
    if (expectedTask !== undefined && expectedTask !== (await works.taskOf(w.store, thread.about)))
      throw new Forbidden("message task must match its thread's subject; nothing was written");
    await works.sessionMayWriteAbout(w.store, w.actor, thread.about);
    if (s.people.has(by) && w.actor.kind === "person" && w.actor.name !== by)
      throw new Forbidden(`only ${by} writes as ${by}; nothing was written`);
    if (w.actor.kind === "agent" && (isLodgeName(by) || isLodgeName(msg.by)))
      throw new Forbidden(
        `an agent never writes as ${isLodgeName(by) ? by : msg.by}; nothing was written`,
      );
    const path = threadPath(thread.id),
      work = workItemKind(thread.about) !== null;
    let content: string;
    try {
      content = writeThread(thread, s.people, work ? "work items" : "records");
    } catch (error) {
      if (!(error instanceof ValueError)) throw error;
      throw new LodgeError(error.message);
    }
    const after = work
      ? null
      : load(
          tree({
            rev: state.current.rev,
            people: state.current.people,
            files: new Map([...state.current.files, [path, content]]),
            attachments: state.current.attachments,
          }),
        );
    const check =
      after === null
        ? checkResult([], [])
        : checkChange(
            load(state.published),
            after,
            w.settings,
            stampOf(now),
            s,
            settle &&
              w.actor.kind === "person" &&
              stamp?.from === "flagged" &&
              (stamp.event === "act-approved" || stamp.event === "act-reversed")
              ? { closedThreadAppend: thread.id }
              : {},
          );
    if (!check.ok)
      return written({
        ids: [thread.id],
        outcome: AddOutcome.CHECK_FAILED,
        check,
        about: thread.about,
      });
    if (dryRun)
      return written({ ids: [thread.id], outcome: AddOutcome.DRY_RUN, check, about: thread.about });
    if (people.has(by) && w.actor.kind === "agent" && forPerson === undefined)
      return relayMessage(w, thread, original, raises, close, check, people);
    const effect = {
      before: null,
      after: {
        thread: thread.id,
        number: thread.messages.length,
        role: msg.by,
        person: forPerson ?? by,
      },
    };
    const stamped =
      stamp === undefined
        ? undefined
        : stamp.event === "act-applied" || stamp.from === "open"
          ? { ...stamp, effect }
          : stamp;
    const commitMessage = `Thread ${thread.id}: ${description}`;
    const outcome = work
      ? await works.publishWork(
          w,
          state,
          thread,
          content,
          commitMessage,
          approves,
          options,
          stamped,
        )
      : await w.store.publish(
          state.current,
          new Map([[path, content]]),
          commitMessage,
          approves,
          stamped,
        );
    if (outcome === PublishOutcome.ALREADY)
      return written({ ids: [thread.id], outcome: AddOutcome.UNCHANGED, check });
    if (outcome === PublishOutcome.REJECTED) {
      if (approves !== null && !(await w.store.held()).some((h) => h.seq === approves))
        throw new NotFound(`nothing is held under number ${approves}`);
      continue;
    }
    if (work) await w.published?.(thread.id);
    const committed =
      commit && outcome === PublishOutcome.STAGED
        ? await w.store.commit([path], commitMessage)
        : null;
    return written({
      ids: [thread.id],
      outcome: outcome === PublishOutcome.PUBLISHED ? AddOutcome.PUBLISHED : AddOutcome.STAGED,
      check,
      committed,
      about: thread.about,
    });
  }
  throw new Conflict(
    "other changes reached the store three times; nothing was written, so try again",
  );
}
export async function listOpen(w: Wiring): Promise<ThreadList> {
  return openIn(await works.withWork(w.store, await readChecked(w)));
}
function openIn(state: works.WithWork): ThreadList {
  const s = state.snapshot,
    items = newestLast(
      [...s.threads.values(), ...state.work.threads.values()].filter(
        (t) => t.state === ThreadState.OPEN,
      ),
    );
  const records = new Map<string, { readonly title: string }>([...s.decisions, ...s.entries]);
  const titles = new Map<string, string>(state.work.titles);
  for (const t of items) {
    const r = records.get(t.about);
    if (r) titles.set(t.about, r.title);
  }
  return { items, titles, read: state.read };
}
export async function show(w: Wiring, ref: string): Promise<ThreadShown> {
  const state = await works.withWork(w.store, await readChecked(w)),
    thread = find(state, ref),
    s = state.snapshot,
    record = s.decisions.has(thread.about) || s.entries.has(thread.about);
  return {
    thread,
    about: record ? level1(s, state.derived, thread.about, state.failing) : null,
    subject: record ? null : ((await w.store.workItem(thread.about))?.title ?? null),
    read: state.read,
  };
}
export async function waiting(w: Wiring): Promise<ThreadsWaiting> {
  return waitingIn(await works.withWork(w.store, await readChecked(w)));
}
export function waitingIn(state: works.WithWork): ThreadsWaiting {
  const listed = openIn(state);
  const forAgent: Thread[] = [],
    forAuthor: Thread[] = [];
  for (const thread of listed.items) {
    const last = thread.messages.at(-1);
    (last && state.snapshot.people.has(last.by) ? forAgent : forAuthor).push(thread);
  }
  return {
    forAgent,
    forAuthor,
    titles: listed.titles,
    read: listed.read,
  };
}
