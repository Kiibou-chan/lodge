import {
  effectiveBasis,
  type ReviewVersion,
  type StepMove,
  type Task,
  type TaskFacts,
} from "#core";
import type { Artefacts } from "./artefacts.ts";
import { Forbidden, LodgeError, NotFound } from "./errors.ts";
import { type Actor, type Clock, type Projects, person } from "./ports.ts";
import type { Runs } from "./runs.ts";
import { ownTask } from "./session-rules.ts";
import { runPlace } from "./step-runs.ts";
import type { Tasks } from "./tasks.ts";
import type { WorkflowStores } from "./workflow-ports.ts";

export interface MoveDeps {
  readonly workflow?: WorkflowStores;
  readonly tasks: Tasks;
  readonly projects: Projects;
  readonly runs: Runs;
  readonly artefacts: Artefacts;
  readonly clock: Clock;
}
// A reversal restores the entry boundary from before the move it undoes.
export function entryBoundary(moves: readonly (StepMove & { readonly seq: number })[]): number {
  const before = new Map<number, number>();
  let seq = 0;
  for (const move of moves) {
    before.set(move.seq, seq);
    seq = move.reverses === null ? move.seq : (before.get(move.reverses) ?? 0);
  }
  return seq;
}
export async function moveFacts(deps: MoveDeps, project: string, id: string) {
  const stores = deps.workflow;
  if (!stores) throw new LodgeError("this project follows no workflow");
  const tasks = await deps.tasks.tasks(project);
  const task = tasks.find((t) => t.id === id);
  if (!task) throw new NotFound(`no task named ${id}`);
  const stored = await stores.workflows.current(project, task.kind);
  const position = await stores.positions.of(project, id);
  if (!stored || !position) throw new LodgeError(`${id} follows no workflow`);
  const workflow = stored.workflow;
  // At done the last step supplies the actor rules for reopening.
  const step =
    workflow.steps.find((s) => s.name === position.step) ??
    (position.step === "done" ? workflow.steps.at(-1) : undefined);
  if (!step) throw new LodgeError(`${id} is at no step of its workflow`);
  const history = await deps.projects.storeFor(project, person("server")).actHistory();
  const children: TaskFacts["children"][number][] = [];
  for (const child of tasks.filter((t) => t.parent === id)) {
    const at = await stores.positions.of(project, child.id);
    if (!at) throw new LodgeError(`${child.id} is at no step of its workflow`);
    const last = (await stores.positions.moves(project, child.id)).at(-1);
    const checks = await stores.claims.of(project, child.id);
    children.push({
      position: at,
      lastMove: last?.seq ?? null,
      lastBasis: last
        ? effectiveBasis(last, history.find((h) => h.seq === last.relayed)?.state ?? null, checks)
        : null,
    });
  }
  const reviews: ReviewVersion[] = [];
  for (const review of await deps.artefacts.reviews(project, id)) {
    const uploader = review.uploader;
    const place =
      uploader && "run" in uploader ? await runPlace(deps.runs, project, uploader.run) : null;
    reviews.push({
      ...review,
      uploader:
        uploader && "run" in uploader
          ? {
              run: uploader.run,
              role: place?.role ?? null,
              step: place?.step ?? null,
              entry: place?.entry ?? null,
            }
          : uploader,
    });
  }
  const moves = await stores.positions.moves(project, id);
  const seq = entryBoundary(moves);
  const gives = new Set(
    (await deps.artefacts.artefacts(project, id))
      .filter((a) => a.versions.some((v) => v.seq > seq))
      .map((a) => a.kind),
  );
  const facts: TaskFacts = {
    position,
    step,
    reviews,
    gives,
    checks: await stores.claims.of(project, id),
    children,
  };
  return { task, workflow, facts, stores, tasks };
}
// A direct move is a person's; a relay names the person whose rights it uses.
export async function moveActor(
  deps: MoveDeps,
  project: string,
  actor: Actor,
  task: Task,
  acts: TaskFacts["step"]["acts"],
  context?: { readonly person: string },
): Promise<"owner" | "relayed" | "agent"> {
  if (actor.kind === "agent" && !context)
    throw new Forbidden("an agent moves only by relay; name --by and --words");
  if (!ownTask(actor, task, await deps.tasks.creator(project, task.id)))
    throw new Forbidden(
      "a session relays moves only on its own task and the tasks it created under it",
    );
  const name = actor.kind === "person" ? actor.name : context?.person;
  const members = await deps.projects.members(project);
  const role = name === undefined ? undefined : members.get(name);
  const owner = role === "owner";
  const allowed =
    owner ||
    (role !== undefined &&
      ((acts.kind === "person" && acts.name === name) ||
        (acts.kind === "person-role" && acts.role === "member")));
  if (!allowed) throw new Forbidden("only a person in acts or an owner may move this task");
  return actor.kind === "agent" ? "relayed" : owner ? "owner" : "agent";
}
