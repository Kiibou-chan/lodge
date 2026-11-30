import type { Raises, Tree } from "#core";
import type { ActEffect, ActHistory, ActStamp, HeldAct, HeldState } from "./act-model.ts";
import { LodgeError } from "./errors.ts";

export interface Now {
  readonly epochMs: number;
  readonly offsetMinutes: number;
}
export interface Clock {
  now(): Now;
  // Wait so that now moves on by at least seconds.
  sleep(seconds: number): Promise<void>;
}
export interface IdSource {
  // At least six random bytes.
  entropy(): Uint8Array;
}
export const PublishOutcome = {
  ALREADY: "already",
  PUBLISHED: "published",
  STAGED: "staged",
  REJECTED: "rejected",
} as const;
export type PublishOutcome = (typeof PublishOutcome)[keyof typeof PublishOutcome];
export const CommitOutcome = {
  COMMITTED: "committed",
  ON_BASE: "on the base branch",
  DETACHED: "on a detached HEAD",
  IN_PROGRESS: "during a merge, rebase, cherry-pick, or revert",
  LOCKED: "git's index is locked by another process",
  FAILED: "git could not commit",
} as const;
export type CommitOutcome = (typeof CommitOutcome)[keyof typeof CommitOutcome];
export interface Committed {
  readonly outcome: CommitOutcome;
  readonly detail: string;
}
export function committed(value: Pick<Committed, "outcome"> & Partial<Committed>): Committed {
  return { detail: "", ...value };
}
export interface Gate {
  readonly published: Tree;
  readonly checked: readonly (readonly [string, Tree])[];
  readonly notes: readonly string[];
}
export function gate(value: Omit<Gate, "notes"> & Partial<Gate>): Gate {
  return { notes: [], ...value };
}
export interface WorkThreadRow {
  readonly id: string;
  readonly about: string;
  readonly text: string;
  // The sequence number of the event that last wrote the thread.
  readonly seq: number;
  // Per message, the sequence number of the event that added it.
  readonly cursors: readonly number[];
  // Per message, the session that wrote it, or null.
  readonly writers: readonly (string | null)[];
  // The session that opened the thread, and the options its question offered.
  readonly session: string | null;
  readonly options: readonly string[] | null;
}
export interface WorkThreadWrite {
  readonly id: string;
  readonly about: string;
  readonly base: string | null;
  readonly text: string;
  // How many messages text holds.
  readonly messages: number;
  // The session writing the new messages; the thread keeps the opening write's session and
  // options as its own, and later writes leave them.
  readonly session?: string | null;
  readonly options?: readonly string[] | null;
}
export interface Store {
  // Commit exactly these paths with checkout identity and hooks, leaving other staged files staged.
  // The outcome explains why when no commit is made.
  commit(paths: readonly string[], message: string): Promise<Committed>;
  // The current and published states from one read.
  trees(): Promise<readonly [Tree, Tree]>;
  // Every attachment’s text by path.
  attachmentTexts(): Promise<ReadonlyMap<string, string>>;
  // Freshness of shared branch data, or null for local data.
  freshness(): Promise<string | null>;
  // What the gate compares for current, the tree trees() returned; a LodgeError when there is no published state.
  gate(current: Tree): Promise<Gate>;
  // Write on base; reject when a written path or the branch tip no longer matches base.
  publish(
    base: Tree,
    writes: ReadonlyMap<string, string>,
    message: string,
    approves?: number | null,
    stamp?: ActStamp,
  ): Promise<PublishOutcome>;
  // The work item of this project under id, or null: a task, a session, or an artefact.
  workItem(id: string): Promise<WorkItem | null>;
  // The threads about work items of this project, by ID, or only those about one work item;
  // these threads are not in the tree.
  workThreads(about?: string): Promise<readonly WorkThreadRow[]>;
  // Write one work-item thread, leaving the tree's head where it is; reject when its stored text
  // is no longer base (null: no such thread yet), when a record thread holds its ID, or when
  // nothing is held under approves.
  publishWorkThread(
    write: WorkThreadWrite,
    message: string,
    approves?: number | null,
    stamp?: ActStamp,
  ): Promise<PublishOutcome>;
  hold(held: HeldDraft): Promise<number>;
  held(): Promise<readonly Held[]>;
  decline(seq: number, reason: string): Promise<void>;
  // Write one moment of an act that has no other effect; "already" when the row is not at from.
  mark(stamp: ActStamp, reason: string | null): Promise<"done" | "already">;
  // Every act of this project in any state, with the moments it was applied and settled.
  actHistory(): Promise<readonly ActHistory[]>;
}
// A task, a session, or an artefact. A task's parent is its parent task, its creator the
// session that created it, and its step its own; an artefact's parent is its task; a session has
// none of these, and only a task has a step.
export interface WorkItem {
  readonly id: string;
  readonly title: string;
  readonly parent: string | null;
  readonly creator: string | null;
  readonly step: string | null;
}
// The agent session a session token belongs to, and the task it works on.
export interface SessionRef {
  readonly id: string;
  readonly task: string;
}
export type Actor =
  | { readonly kind: "person"; readonly name: string }
  | { readonly kind: "agent"; readonly role: string | null; readonly session: SessionRef | null };
export function person(name: string): Actor {
  return { kind: "person", name };
}
export function agent(role: string | null = null, session: SessionRef | null = null): Actor {
  return { kind: "agent", role, session };
}
// Lodge itself, writing as no person and no token: settling, assigning branches.
export const LODGE = { kind: "lodge" } as const;
export type Writer = Actor | typeof LODGE;
export function actorText(actor: Writer): string {
  const text =
    actor.kind === "lodge"
      ? "server"
      : actor.kind === "person"
        ? actor.name
        : actor.role === null
          ? "agent"
          : `agent ${actor.role}`;
  if (/[\p{Cc}\p{Zl}\p{Zp}]/u.test(text))
    throw new LodgeError("actor text must not contain control characters or line breaks");
  return text;
}
export const Role = { OWNER: "owner", MEMBER: "member" } as const;
export type Role = (typeof Role)[keyof typeof Role];
export interface Projects {
  create(
    project: string,
    owner: string,
    settings?: Readonly<Record<string, unknown>>,
  ): Promise<void>;
  settings(project: string): Promise<Readonly<Record<string, unknown>> | null>;
  names(): Promise<readonly string[]>;
  members(project: string): Promise<ReadonlyMap<string, Role>>;
  addMember(project: string, person: string, role: Role, by: Actor): Promise<void>;
  storeFor(project: string, actor: Actor): Store;
}

export type HeldDraft = HeldAdd | HeldMessage | HeldAct;
export interface HeldAdd {
  readonly kind: "add";
  readonly person: string;
  readonly by: string;
  readonly drafts: readonly (readonly [string, string])[];
  readonly attachments: readonly (readonly [string, string])[];
  readonly importing: boolean;
  readonly message: string;
}
/** @public */
export interface HeldMessage {
  readonly kind: "message";
  readonly person: string;
  readonly by: string;
  readonly operation: "ask" | "reply" | "close";
  readonly ref: string;
  readonly raises: Raises | null;
  readonly text: string | null;
  readonly where: string;
  readonly when: string;
}
export type Held = HeldDraft & {
  readonly seq: number;
  readonly at: string;
  readonly state: HeldState;
  // An applied act's effect.
  readonly effect?: ActEffect;
};
