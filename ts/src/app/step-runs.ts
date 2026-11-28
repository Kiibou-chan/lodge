import type { AgentKind, MovesOn, Task } from "#core";
import type { Placements } from "./placements.ts";
import type { Actor } from "./ports.ts";
import type { RunPlace, RunStamp } from "./run-model.ts";
import { type Runs, stampFor } from "./runs.ts";
import type { StartVerdict } from "./start-rules.ts";
import type {
  GitFacts,
  Positions,
  Settings,
  StartGate,
  StepStart,
  Workflows,
} from "./workflow-ports.ts";

// What a launch for a step reads: the gate, the project's workflow stores (null when lodge holds
// none), and the git facts behind a branch's tip (null when lodge reads none).
export interface StepRunDeps {
  readonly gate: StartGate;
  readonly workflow: {
    readonly workflows: Pick<Workflows, "current">;
    readonly positions: Pick<Positions, "of">;
    readonly settings: Pick<Settings, "of">;
  } | null;
  readonly facts: Pick<GitFacts, "tip"> | null;
}
// A step run as asked for: its step, the role of the step's acts, the entry it is for, and the one
// machine the step's runs_on allows, null for any.
export interface StepFor {
  readonly step: string;
  readonly role: string;
  readonly entry: number;
  readonly only: string | null;
}
const RUNNER = "runner:";
const LEAVES: Record<Exclude<MovesOn["kind"], "next">, string> = {
  go: "a go",
  findings: "its review findings",
  "children-done": "its children being done",
};

// The step run of kind on task for the step named, or why it is refused: the project follows no
// workflow, the task is at no step, the step is neither the task's current one nor the one its
// `then` names, a person acts it, the current step moves on by other than `next` for a run of the
// one after it, or its runs_on refuses kind; a step on a runner never starts in the cloud.
export async function stepOf(
  deps: StepRunDeps,
  project: string,
  task: Task,
  name: string,
  kind: AgentKind,
): Promise<StepFor | string> {
  const stores = deps.workflow;
  const stored = stores === null ? null : await stores.workflows.current(project, task.kind);
  if (stores === null || stored === null) return "this project follows no workflow";
  const position = await stores.positions.of(project, task.id);
  if (position === null) return `${task.id} is at no step of its workflow`;
  const { steps } = stored.workflow;
  const current = steps.find((s) => s.name === position.step);
  const chosen =
    name === position.step || current?.onPass === name
      ? steps.find((s) => s.name === name)
      : undefined;
  if (chosen === undefined)
    return `${task.id} is at step ${position.step}; a step run starts for that step or the one after it`;
  if (chosen.acts.kind !== "agent") return `step ${name} is acted by a person, not by a session`;
  if (name !== position.step && current !== undefined && current.movesOn.kind !== "next")
    return `${task.id} leaves step ${position.step} by ${LEAVES[current.movesOn.kind]}; start ${name} once it has moved on`;
  const entry = name === position.step ? position.entry : (position.entries[name] ?? 0) + 1;
  const runsOn = chosen.runsOn;
  if (runsOn === "server") return "a step that runs on the server is not built";
  if (runsOn === "cloud" && kind !== "cloud")
    return `step ${name} runs in the cloud; launch it as cloud`;
  if (runsOn !== "cloud" && kind === "cloud")
    return `step ${name} runs on a runner; launch it as claude-code or codex`;
  if (runsOn !== "cloud" && runsOn !== "any-runner" && !runsOn.startsWith(RUNNER))
    return `step ${name} runs on ${runsOn}, which lodge does not know`;
  const only = runsOn.startsWith(RUNNER) ? runsOn.slice(RUNNER.length) : null;
  return { step: name, role: chosen.acts.role, entry, only };
}
// The start the gate is asked about once step 4's rule allowed it, or why it is refused: a session
// with no role starts no step run, and the gate's own reasons.
export async function gated(
  deps: StepRunDeps,
  placements: Pick<Placements, "counts">,
  at: { readonly project: string; readonly actor: Actor; readonly task: Task },
  run: StepFor,
  verdict: Extract<StartVerdict, { kind: "allowed" }>,
): Promise<StepStart | string> {
  if (at.actor.kind === "agent" && at.actor.role === null)
    return "a session with no role starts no step run";
  const live =
    verdict.starter === "person" ? 0 : (await placements.counts(at.project, verdict.starter)).live;
  const start: StepStart = { ...at, step: run.step, depth: verdict.depth, live };
  const reasons = await deps.gate.beforeStart(start);
  return reasons.length === 0 ? start : reasons.join("; ");
}
// The run's place and stamp at its start: a step run's role, step, entry, and the tip of its task's
// branch (its plan's for a child), null when it cannot be read; a plain run's stamp is where its
// task stands.
export async function placing(
  deps: StepRunDeps,
  project: string,
  task: Task,
  run: StepFor | null,
  show: (id: string) => Promise<Task>,
): Promise<{ readonly place: RunPlace | null; readonly stamp: RunStamp | null }> {
  if (run === null)
    return {
      place: null,
      stamp: await stampFor(deps.workflow?.positions ?? null, project, task.id),
    };
  const { step, role, entry } = run;
  const tip = await tipOf(deps, project, task, show).catch(() => null);
  return { place: { role, step, entry, tip }, stamp: { step, entry } };
}
// The tip of task's branch, its plan's for a child, null when lodge reads none.
async function tipOf(
  deps: StepRunDeps,
  project: string,
  task: Task,
  show: (id: string) => Promise<Task>,
): Promise<string | null> {
  const branch = task.branch ?? (task.parent === null ? null : (await show(task.parent)).branch);
  const repository =
    deps.workflow === null ? null : (await deps.workflow.settings.of(project)).repository;
  if (deps.facts === null || repository === null || branch === null) return null;
  return deps.facts.tip(repository, branch);
}
/** @public */
// A run's role, step, entry, and start tip, each null for a plain run; null for no such run.
export async function runPlace(
  runs: Pick<Runs, "runs">,
  project: string,
  run: string,
): Promise<RunPlace | null> {
  const found = (await runs.runs(project)).find((r) => r.id === run);
  if (found === undefined) return null;
  return found.place ?? { role: null, step: null, entry: null, tip: null };
}
