import {
  byCodePoint,
  instant,
  newestLast,
  type Scope,
  type Task,
  type Thread,
  ThreadState,
} from "#core";
import type { ArtefactKind, Artefacts, ArtefactVersion } from "./artefacts.ts";
import { Forbidden, NotFound } from "./errors.ts";
import type { Actor, Store } from "./ports.ts";
import type { Run } from "./run-model.ts";
import type { Runs } from "./runs.ts";
import { ownTask } from "./session-rules.ts";
import { readState } from "./state.ts";
import type { Tasks } from "./tasks.ts";
import { withWork } from "./work-threads.ts";

interface BriefPorts {
  readonly tasks: Tasks;
  readonly runs: Runs;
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
// last event of a task covers exactly these.
export const BRIEF_PARTS = [
  "task",
  "parent",
  "children",
  "artefacts",
  "decisions",
  "threads",
  "sessions",
] as const;
export type BriefPart = (typeof BRIEF_PARTS)[number];
// What a session reads first about a task: the task with its parent and children, the newest
// version of each of its artefacts, the current decisions whose work item is the task's ID, the
// open threads about the task, its artefacts, and its sessions, and what its sessions reported.
export interface Brief extends Readonly<Record<BriefPart, unknown>> {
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
