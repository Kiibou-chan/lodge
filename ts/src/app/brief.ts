import {
  byCodePoint,
  type ClaimCheck,
  effectiveBasis,
  type Flag,
  instant,
  newestLast,
  type Scope,
  type Step,
  type StepMove,
  type StepPosition,
  type Task,
  type Thread,
  ThreadState,
} from "#core";
import type { ArtefactKind, Artefacts, ArtefactVersion } from "./artefacts.ts";
import { Forbidden, NotFound } from "./errors.ts";
import { entryBoundary } from "./move-actors.ts";
import type { Actor, Clock, Store } from "./ports.ts";
import type { Run } from "./run-model.ts";
import type { Runs } from "./runs.ts";
import { ownTask } from "./session-rules.ts";
import { readState } from "./state.ts";
import { taskFlags } from "./task-flags.ts";
import type { Tasks } from "./tasks.ts";
import { withWork } from "./work-threads.ts";
import type { WorkflowStores } from "./workflow-ports.ts";

interface BriefPorts {
  readonly tasks: Tasks;
  readonly runs: Pick<Runs, "runs" | "history">;
  readonly clock?: Clock;
  readonly workflow?:
    | {
        readonly workflows: Pick<WorkflowStores["workflows"], "current">;
        readonly positions: Pick<WorkflowStores["positions"], "of" | "moves">;
        readonly claims: Pick<WorkflowStores["claims"], "of">;
        readonly settings: Pick<WorkflowStores["settings"], "of">;
      }
    | undefined;
  readonly artefacts: Artefacts;
  // The project's store, for its decisions and the threads about its work items.
  readonly store: Store;
}
interface BriefArtefact {
  readonly id: string;
  readonly name: string;
  readonly kind: ArtefactKind;
  readonly versions: number;
  readonly newest: ArtefactVersion;
}
interface BriefDecision {
  readonly id: string;
  readonly title: string;
  readonly scope: Scope;
  readonly decidedBy: string;
  readonly date: string;
  readonly statement: string;
  readonly byPerson: boolean;
}
// A thread with, for each message, whether a person of the project wrote it.
interface BriefThread extends Thread {
  readonly byPerson: readonly boolean[];
}
// The parts of a brief whose change since the person read the task refuses her launch; the
// last event of a task covers their event-backed dependencies.
// Time alone may change an advisory silent flag without invalidating the read.
export const BRIEF_PARTS = [
  "task",
  "parent",
  "children",
  "artefacts",
  "decisions",
  "threads",
  "sessions",
  "workflow",
  "flags",
] as const;
export type BriefPart = (typeof BRIEF_PARTS)[number];
// What a session reads first about a task: the task with its parent and children, the newest
// version of each of its artefacts, the current decisions whose work item is the task's ID, the
// open threads about the task, its artefacts, and its sessions, and what its sessions reported.
export interface Brief extends Readonly<Record<BriefPart, unknown>> {
  readonly workflow: BriefWorkflow | null;
  readonly flags: readonly Flag[];
  readonly task: Task;
  readonly parent: Task | null;
  readonly children: readonly Task[];
  readonly artefacts: readonly BriefArtefact[];
  readonly decisions: readonly BriefDecision[];
  readonly threads: readonly BriefThread[];
  readonly sessions: readonly Run[];
  // Threads about these work items whose stored text lodge could not read.
  readonly unread: readonly string[];
}
interface BriefWorkflow {
  readonly position: StepPosition;
  readonly version: number;
  readonly takes: readonly { readonly kind: string; readonly versions: readonly string[] }[];
  readonly gives: readonly { readonly kind: string; readonly versions: readonly string[] }[];
  readonly checklist: readonly {
    readonly item: string;
    readonly reported: readonly string[];
    readonly check: ClaimCheck | null;
    readonly checkable: boolean;
  }[];
  readonly moves: readonly (StepMove & {
    readonly seq: number;
    readonly person: string | null;
    readonly confirmed: boolean;
  })[];
}
async function workflowBrief(
  ports: BriefPorts,
  project: string,
  task: Task,
  sessions: readonly Run[],
): Promise<BriefWorkflow | null> {
  const stores = ports.workflow;
  if (!stores) return null;
  const stored = await stores.workflows.current(project, task.kind);
  const position = await stores.positions.of(project, task.id);
  if (!stored || !position) return null;
  const step: Step | undefined = stored.workflow.steps.find((s) => s.name === position.step);
  const moves = [...(await stores.positions.moves(project, task.id))].sort((a, b) => a.seq - b.seq);
  const checks = [...(await stores.claims.of(project, task.id))].sort((a, b) => a.seq - b.seq);
  const acts = await ports.store.actHistory();
  const boundary = entryBoundary(moves);
  const own = await ports.artefacts.artefacts(project, task.id);
  const parent = task.parent ? await ports.artefacts.artefacts(project, task.parent) : [];
  const versions = (kinds: readonly string[], output: boolean) =>
    kinds.map((kind) => ({
      kind,
      versions: (output ? own : [...parent, ...own])
        .filter((a) => a.kind === kind)
        .flatMap((a) => {
          const version = a.versions.filter((v) => !output || v.seq > boundary).at(-1);
          return version ? [`${a.id} · version ${version.version}`] : [];
        }),
    }));
  return {
    position,
    version: stored.version,
    takes: versions(step?.takes ?? [], false),
    gives: versions(step?.gives ?? [], true),
    checklist: (step?.checklist ?? []).map((item) => ({
      item: item.item,
      reported: sessions
        .filter((r) => r.stamp?.step === position.step && r.stamp.entry === position.entry)
        .flatMap((r) =>
          r.steps
            .filter((s) => s.text === item.item)
            .map(
              (s) =>
                `${r.id} · ${s.state}${s.commit ? ` · commit ${s.commit}` : ""}${s.into ? ` · into ${s.into}` : ""}`,
            ),
        ),
      check:
        checks
          .filter(
            (c) =>
              c.step === position.step &&
              c.entry === position.entry &&
              c.item === item.item &&
              c.kind === item.check,
          )
          .at(-1) ?? null,
      checkable: item.check !== null,
    })),
    moves: moves.slice(-5).map((move) => {
      const act = acts.find((a) => a.seq === move.relayed);
      return {
        ...move,
        basis: effectiveBasis(move, act?.state ?? null, checks),
        person: act?.person ?? null,
        confirmed: act?.state === "approved",
      };
    }),
  };
}
// A person and a project token read any task's brief, a session its own task's and those of
// the tasks it created under it.
export async function taskBrief(
  ports: BriefPorts,
  project: string,
  actor: Actor,
  id: string,
): Promise<Brief> {
  const tasks = await ports.tasks.tasks(project);
  const task = tasks.find((t) => t.id === id);
  if (!task) throw new NotFound(`no task named ${id}`);
  if (!ownTask(actor, task, await ports.tasks.creator(project, id))) {
    const session = actor.kind === "agent" ? actor.session : null;
    throw new Forbidden(
      `session ${session?.id} reads the brief of its task ${session?.task} and the tasks it created under it only, not of ${id}`,
    );
  }
  const artefacts = await ports.artefacts.artefacts(project, id);
  const sessions = (await ports.runs.runs(project)).filter((run) => run.task === id);
  const state = await withWork(ports.store, await readState(ports.store));
  const people = state.snapshot.people;
  const subjects = new Set([id, ...artefacts.map((a) => a.id), ...sessions.map((s) => s.id)]);
  const decisions = [...state.snapshot.decisions.values()]
    .filter((d) => d.workItem === id && state.derived.status.get(d.id) === "current")
    .sort((a, b) => instant(a.date) - instant(b.date) || byCodePoint(a.id, b.id));
  return {
    workflow: await workflowBrief(ports, project, task, sessions),
    flags: ports.clock
      ? ((
          await taskFlags(
            { ...ports, clock: ports.clock, workflow: ports.workflow ?? null },
            project,
            id,
          )
        )[0]?.flags ?? [])
      : [],
    task,
    parent: tasks.find((t) => t.id === task.parent) ?? null,
    children: tasks.filter((t) => t.parent === id),
    artefacts: artefacts.flatMap(({ id, name, kind, versions }) => {
      const newest = versions.at(-1);
      return newest ? [{ id, name, kind, versions: versions.length, newest }] : [];
    }),
    decisions: decisions.map(({ id, title, scope, decidedBy, date, statement }) => ({
      id,
      title,
      scope,
      decidedBy,
      date,
      statement,
      byPerson: people.has(decidedBy),
    })),
    threads: newestLast(
      [...state.work.threads.values()].filter(
        (t) => t.state === ThreadState.OPEN && subjects.has(t.about),
      ),
    ).map((t) => ({ ...t, byPerson: t.messages.map((m) => people.has(m.by)) })),
    sessions,
    unread: [...state.work.rows.values()]
      .filter((row) => subjects.has(row.about) && !state.work.threads.has(row.id))
      .map((row) => row.id),
  };
}
