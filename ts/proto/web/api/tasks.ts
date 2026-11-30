import { call } from "./client.ts";
import type { Thread } from "./records.ts";

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly kind: "plan" | "task";
  readonly parent: string | null;
  readonly assignee: string | null;
  readonly state: "open" | "done";
}
export type Acts =
  | { readonly kind: "person-role"; readonly role: string }
  | { readonly kind: "person"; readonly name: string }
  | { readonly kind: "lodge" }
  | { readonly kind: "agent"; readonly role: string };
export type MovesOn =
  | { readonly kind: "go" | "next" | "children-done" }
  | { readonly kind: "findings"; readonly above: string };
export interface Step {
  readonly name: string;
  readonly acts: Acts;
  readonly movesOn: MovesOn;
  readonly reviews: number;
  readonly onFail: string | null;
  readonly onPass: string;
}
interface Kinds {
  readonly kind: string;
  // The names of the artefact versions of this kind at the step's entry.
  readonly versions: readonly string[];
}
interface ChecklistLine {
  readonly item: string;
  readonly reported: readonly string[];
  readonly check: { readonly outcome: "confirmed" | "unknown"; readonly reason: string } | null;
}
export interface Move {
  readonly from: string | null;
  readonly to: string;
  readonly basis: string;
  readonly by: string;
  readonly reason: string | null;
  readonly at: string;
  readonly seq: number;
}
export interface Session {
  readonly id: string;
  readonly agent: string;
  readonly started: string;
  readonly status: string | null;
  readonly steps: readonly { readonly text: string; readonly state: string }[];
  readonly ended: { readonly by: string; readonly at: string } | null;
  readonly stamp: { readonly step: string; readonly entry: number } | null;
}
export interface Artefact {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly versions: number;
  readonly newest: { readonly size: number; readonly by: string; readonly at: string };
}
export interface TaskDecision {
  readonly id: string;
  readonly title: string;
  readonly statement: string;
  readonly decidedBy: string;
  readonly date: string;
}
type TaskFlag =
  | { readonly kind: "silent"; readonly run: string; readonly since: string }
  | { readonly kind: "fix-round"; readonly step: string; readonly round: number };
export interface Position {
  readonly step: string;
  readonly entry: number;
  readonly since: string;
}
export interface TaskWorkflow {
  readonly position: Position;
  readonly takes: readonly Kinds[];
  readonly gives: readonly Kinds[];
  readonly checklist: readonly ChecklistLine[];
  readonly moves: readonly Move[];
}
// Everything about one task, as the `brief` operation answers it.
export interface TaskView {
  readonly task: Task;
  readonly parent: Task | null;
  readonly children: readonly Task[];
  // Null in a project that follows no workflow.
  readonly workflow: TaskWorkflow | null;
  readonly flags: readonly TaskFlag[];
  readonly sessions: readonly Session[];
  readonly artefacts: readonly Artefact[];
  readonly threads: readonly Thread[];
  readonly decisions: readonly TaskDecision[];
}
export interface TaskGroup {
  readonly task: Task;
  readonly children: readonly Task[];
}

export const readTask = (project: string, task: string) =>
  call<TaskView>("brief", { project, task });
export const listTasks = async (project: string) =>
  (await call<{ readonly items: readonly TaskGroup[] }>("task-list", { project })).items;

// The step each task is at; the API has no single read for it, so this reads every task.
export async function readPositions(
  project: string,
  groups: readonly TaskGroup[],
): Promise<ReadonlyMap<string, Position>> {
  const ids = groups.flatMap((group) => [group.task.id, ...group.children.map((c) => c.id)]);
  const views = await Promise.all(ids.map((id) => readTask(project, id)));
  return new Map(
    views.flatMap((view) => (view.workflow ? [[view.task.id, view.workflow.position]] : [])),
  );
}

// The steps of the workflow that tasks of `kind` follow, empty when the project follows none.
export const readSteps = async (project: string, kind: Task["kind"]) =>
  (
    await call<{ readonly workflow: { readonly steps: readonly Step[] } } | null>("workflow-show", {
      project,
      kind,
    })
  )?.workflow.steps ?? [];

export const moveOn = (project: string, task: string) => call("go", { project, task });
export const moveBack = (project: string, task: string, reason: string, target: string | null) =>
  call("back", { project, task, reason, target });

// The newest version of an artefact as text.
export async function readArtefact(project: string, id: string): Promise<string> {
  const got = await call<{ readonly bytes: string }>("artefact-get", {
    project,
    id,
    version: null,
  });
  return new TextDecoder().decode(Uint8Array.from(atob(got.bytes), (c) => c.charCodeAt(0)));
}
