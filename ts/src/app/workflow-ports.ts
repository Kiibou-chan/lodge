import type {
  ActKind,
  ClaimCheck,
  Outcome,
  ProcessSettings,
  StepMove,
  StepPosition,
  StoredActRules,
  StoredWorkflow,
  Task,
  TaskChange,
  TaskKind,
  Workflow,
} from "#core";
import type { ActEffect, ActStamp } from "./act-model.ts";
import type { Actor, Writer } from "./ports.ts";

// Every write taking a stamp is the one write of an act's moment: "already" when the act is not at
// the stamp's from state, and then it writes nothing.
export interface Workflows {
  // Read-only placement validation; writes validate again inside their transaction.
  preview(
    project: string,
    workflow: Workflow,
    map: Readonly<Record<string, string>>,
  ): Promise<void>;
  adoptMany(
    project: string,
    writer: Writer,
    documents: readonly { readonly text: string; readonly workflow: Workflow }[],
    map: Readonly<Record<string, string>>,
    stamp: ActStamp | null,
  ): Promise<readonly StoredWorkflow[] | "already">;
  current(project: string, kind: TaskKind): Promise<StoredWorkflow | null>;
  history(project: string, kind: TaskKind): Promise<readonly StoredWorkflow[]>;
  set(
    project: string,
    writer: Writer,
    text: string,
    workflow: Workflow,
    map: Readonly<Record<string, string>>,
    stamp: ActStamp | null,
  ): Promise<StoredWorkflow | "already">;
}
export interface Positions {
  of(project: string, task: string): Promise<StepPosition | null>;
  all(project: string): Promise<readonly StepPosition[]>;
  moves(project: string, task: string): Promise<readonly (StepMove & { readonly seq: number })[]>;
  move(
    project: string,
    writer: Writer,
    move: StepMove,
    task: TaskChange | null,
    stamp: ActStamp | null,
  ): Promise<StepPosition | "already">;
  restore(
    project: string,
    writer: Writer,
    move: number,
    reason: string,
    stamp: ActStamp | null,
  ): Promise<StepPosition | "already">;
}
// `record` assigns the check its `seq` and answers it; `of` answers checks in `seq` order, and the
// engine sorts them by `seq` itself, so the last check of an item is the one with the highest `seq`.
export interface Claims {
  record(project: string, writer: Writer, check: Omit<ClaimCheck, "seq">): Promise<ClaimCheck>;
  of(project: string, task: string): Promise<readonly ClaimCheck[]>;
}
export interface Settings {
  of(project: string): Promise<ProcessSettings & { readonly seq: number }>;
  // A stamped effect.after gains settingsVersion, the process-set seq written atomically.
  // read, when supplied, must equal the stored settings or the write answers Conflict.
  // withdrawFrom: a settings version whose claim checks, and those of later versions with the
  // same repository, are withdrawn by this write.
  set(
    project: string,
    writer: Writer,
    settings: ProcessSettings,
    withdrawFrom: number | null,
    stamp: ActStamp | null,
    read?: ProcessSettings,
  ): Promise<(ProcessSettings & { readonly seq: number }) | "already">;
  acts(project: string): Promise<StoredActRules>;
  // read: the rules the write was made from; a Conflict, writing nothing, when they have moved.
  setActs(
    project: string,
    writer: Writer,
    read: StoredActRules,
    rules: StoredActRules,
    stamp: ActStamp | null,
  ): Promise<StoredActRules | "already">;
}
export type FactAnswer = { readonly outcome: Outcome; readonly reason: string };
export interface GitFacts {
  commitOn(
    repository: string,
    sha: string,
    branch: string,
    base: string,
    startTip: string | null,
  ): Promise<FactAnswer>;
  // Rejects on a refused name, a path that is no repository, or a missing git; a rejection is never no tip.
  tip(repository: string, branch: string): Promise<string | null>;
  pushed(repository: string, remote: string, branch: string, sha: string): Promise<FactAnswer>;
  merged(repository: string, branch: string, into: string): Promise<FactAnswer>;
}
// A launch for a step that step 4's fixed rule allowed: the asker, the new run's depth, and the
// runs not ended in its chain.
export interface StepStart {
  readonly project: string;
  readonly actor: Writer;
  readonly task: Task;
  readonly step: string;
  readonly depth: number;
  readonly live: number;
}
export interface StartGate {
  // The reasons the start is refused; empty when it may start.
  beforeStart(start: StepStart): Promise<readonly string[]>;
  started(start: StepStart, run: string): Promise<void>;
}
export interface ActPorts {
  readonly handlers: ActHandlers;
  readonly settings: Pick<Settings, "acts">;
  // The members of the request's project.
  readonly members: { has(person: string): boolean };
  // The ID of the project token the actor holds; null for a session token or none.
  readonly token: string | null;
}
export interface ActHandler {
  readonly scope: "task" | "project";
  check(
    project: string,
    actor: Actor,
    payload: unknown,
    context?: {
      readonly person: string;
      readonly task?: string | null;
      readonly words?: string;
      readonly where?: string;
      readonly when?: string | null;
    },
  ): Promise<readonly string[]>;
  apply(
    project: string,
    actor: Actor,
    payload: unknown,
    stamp: ActStamp,
    context?: {
      readonly person: string;
      readonly task?: string | null;
      readonly words?: string;
      readonly where?: string;
      readonly when?: string | null;
    },
  ): Promise<ActEffect | "already">;
  confirm?(
    project: string,
    actor: Actor,
    effect: ActEffect,
    stamp: ActStamp,
  ): Promise<"done" | "already">;
  // Consequences after a flagged act has been confirmed and its write committed.
  confirmed?(project: string, effect: ActEffect): Promise<void>;
  // A reason the effect can no longer be reversed; null when it can.
  reversible(project: string, effect: ActEffect): Promise<string | null>;
  reverse(
    project: string,
    actor: Actor,
    effect: ActEffect,
    reason: string,
    stamp: ActStamp,
  ): Promise<"done" | "already">;
}
export type ActHandlers = Partial<Readonly<Record<ActKind, ActHandler>>>;
export interface WorkflowStores {
  readonly workflows: Workflows;
  readonly positions: Positions;
  readonly claims: Claims;
  readonly settings: Settings;
}
export const ALLOW_ALL: StartGate = {
  async beforeStart() {
    return [];
  },
  async started() {},
};
// The gate until the moves slice's: a session starts no step run, a person any.
export const SESSION_STEP_RUNS_OFF: StartGate = {
  async beforeStart(start) {
    return start.actor.kind === "agent"
      ? ["step runs started by sessions are not enabled yet; a person may start one"]
      : [];
  },
  async started() {},
};
