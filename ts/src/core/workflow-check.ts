import { ArtefactKind } from "./artefact-kinds.ts";
import { MAX_DEPTH, MAX_LIVE_PER_ROOT } from "./runner-modes.ts";
import { TaskKind } from "./tasks.ts";
import { hasHidden, strip } from "./text.ts";
import { isMachineId } from "./work-items.ts";
import {
  END_STEP,
  type StartRules,
  type Step,
  type Workflow,
  type WorkflowProblem,
} from "./workflow.ts";
import { agentRoleProblem, quote, WORKFLOW_NAME } from "./workflow-names.ts";

type Report = (message: string) => void;
const ARTEFACT_KINDS: readonly string[] = Object.values(ArtefactKind);
const PLACES = ["server", "any-runner", "cloud"];
const RUNNER = "runner:";
const CLAIMS = ["commit", "pushed", "merged", "gate"];
const ITEM_LENGTH = 200;

function placeProblem(runsOn: string): string | null {
  if (PLACES.includes(runsOn)) return null;
  if (runsOn.startsWith(RUNNER) && isMachineId(runsOn.slice(RUNNER.length))) return null;
  return `unknown 'runs_on' value ${quote(runsOn)}`;
}
function actsProblems(step: Step, report: Report): void {
  const acts = step.acts;
  if (acts.kind === "person" && !WORKFLOW_NAME.test(acts.name))
    report(`malformed person ${quote(acts.name)}`);
  if (acts.kind === "agent") {
    const problem = agentRoleProblem(acts.role);
    if (problem) report(problem);
  }
  const byPerson = acts.kind === "person" || acts.kind === "person-role";
  if (step.movesOn.kind === "go" && !byPerson)
    report("'go' needs 'acts' to name a person or a person role");
  if (acts.kind === "person-role" && step.movesOn.kind !== "go")
    report(`person role ${quote(acts.role)} only on a 'go' step`);
  if (step.starts !== "hand" && acts.kind !== "agent")
    report(`'starts: ${step.starts}' needs an agent role in 'acts'`);
}
function checklistProblems(step: Step, report: Report): void {
  const seen = new Set<string>();
  for (const { item, check } of step.checklist) {
    if (
      item === "" ||
      strip(item) !== item ||
      hasHidden(item) ||
      Array.from(item).length > ITEM_LENGTH
    )
      report(
        `checklist item ${quote(item)} must be one line of visible text, at most ${ITEM_LENGTH} characters, with no space at either end`,
      );
    if (seen.has(item)) report(`duplicate checklist item ${quote(item)}`);
    seen.add(item);
    if (check !== null && !CLAIMS.includes(check)) report(`unknown check ${quote(check)}`);
  }
  if (step.requires === "checked" && !step.checklist.some((c) => c.check !== null))
    report("'requires: checked' needs a checklist item with a 'check'");
}
function stepProblems(kind: TaskKind, step: Step, report: Report): void {
  actsProblems(step, report);
  const findings = step.movesOn.kind === "findings";
  if (findings && !(Number.isInteger(step.reviews) && step.reviews >= 1 && step.reviews <= 5))
    report("'reviews' must be an integer from 1 to 5");
  if (!findings && step.reviews !== 1)
    report("'reviews' must be 1 on a step without 'no_findings_above'");
  if (findings && !step.gives.includes(ArtefactKind.REVIEW))
    report("'no_findings_above' needs 'review' in 'gives'");
  if (findings && step.onFail === null)
    report("'no_findings_above' needs an 'on_fail' to send failing work to");
  if (step.movesOn.kind === "children-done" && kind !== TaskKind.PLAN)
    report("'children_done' only in a 'plan' document: a task has no children");
  if (step.onFail !== null && step.movesOn.kind === "next")
    report("'on_fail' on a 'next' step: a 'next' step cannot fail");
  for (const [key, kinds] of [
    ["takes", step.takes],
    ["gives", step.gives],
  ] as const)
    for (const k of kinds)
      if (!ARTEFACT_KINDS.includes(k)) report(`unknown artefact kind ${quote(k)} in '${key}'`);
  const place = placeProblem(step.runsOn);
  if (place) report(place);
  checklistProblems(step, report);
}
function edgeProblems(steps: readonly Step[], at: (i: number) => Report): void {
  const index = new Map<string, number>();
  steps.forEach((s, i) => {
    if (!index.has(s.name)) index.set(s.name, i);
  });
  const namedByThen = new Set(steps.map((s) => s.then));
  const fixSteps = new Set<number>();
  for (const [i, s] of steps.entries()) {
    if (s.onFail === null) continue;
    const target = index.get(s.onFail);
    if (target === undefined) at(i)(`'on_fail' names no step: ${quote(s.onFail)}`);
    else if (target > i && !namedByThen.has(s.onFail)) fixSteps.add(target);
    else if (target > i)
      at(i)(
        `'on_fail' names ${quote(s.onFail)}, a later step that a 'then' names; it must name an earlier step or a fix step`,
      );
    else if (target === i) at(i)("'on_fail' must name an earlier step or a fix step");
  }
  for (const [i, s] of steps.entries()) {
    const sender = fixSteps.has(i) ? lastSender(steps, s.name) : undefined;
    const target = s.then === END_STEP ? steps.length : index.get(s.then);
    if (target === undefined) at(i)(`'then' names no step: ${quote(s.then)}`);
    else if (sender !== undefined && target > sender)
      at(i)(
        `a fix step's 'then' must name a step at or before ${quote(steps[sender]?.name ?? "")}`,
      );
    else if (sender === undefined && target <= i) at(i)("'then' must name a later step or 'done'");
  }
  pathProblems(steps, index, at);
}
function lastSender(steps: readonly Step[], fix: string): number {
  return steps.reduce((last, s, i) => (s.onFail === fix ? i : last), -1);
}
function pathProblems(
  steps: readonly Step[],
  index: Map<string, number>,
  at: (i: number) => Report,
): void {
  const edges = steps.map((s) =>
    [s.then, s.onFail].flatMap((name) => (name === null ? [] : (index.get(name) ?? []))),
  );
  const reached = new Set([0]);
  for (const i of reached) for (const j of edges[i] ?? []) reached.add(j);
  const finishes = new Set<number>();
  let grew = true;
  while (grew) {
    grew = false;
    steps.forEach((s, i) => {
      if (finishes.has(i)) return;
      if (s.then === END_STEP || (edges[i] ?? []).some((j) => finishes.has(j))) {
        finishes.add(i);
        grew = true;
      }
    });
  }
  const first = quote(steps[0]?.name ?? "");
  steps.forEach((_, i) => {
    if (!reached.has(i)) at(i)(`no path from ${first} reaches it`);
    if (!finishes.has(i)) at(i)("no path from it reaches 'done'");
  });
}
function startProblems(start: StartRules, report: Report): void {
  for (const [key, roles] of Object.entries(start.mayStartRoles)) {
    if (agentRoleProblem(key) !== null)
      report(`'may_start' key ${quote(key)} is not an agent role`);
    for (const role of roles)
      if (agentRoleProblem(role) !== null)
        report(`role ${quote(role)} listed under ${quote(key)} is not an agent role`);
  }
  if (!(Number.isInteger(start.maxDepth) && start.maxDepth >= 0 && start.maxDepth <= MAX_DEPTH))
    report(`'max_depth' must be from 0 to ${MAX_DEPTH}`);
  if (
    !(Number.isInteger(start.maxLive) && start.maxLive >= 1 && start.maxLive <= MAX_LIVE_PER_ROOT)
  )
    report(`'max_live' must be from 1 to ${MAX_LIVE_PER_ROOT}`);
}
export function checkWorkflow(workflow: Workflow): readonly WorkflowProblem[] {
  const problems: WorkflowProblem[] = [];
  const report =
    (step: string | null): Report =>
    (message) =>
      problems.push({ step, message });
  const steps = workflow.steps;
  if (steps.length === 0) report(null)("a workflow needs at least one step");
  const names = new Set<string>();
  for (const step of steps) {
    const onStep = report(step.name);
    if (!WORKFLOW_NAME.test(step.name)) onStep(`malformed step name ${quote(step.name)}`);
    if (step.name === END_STEP) onStep(`no step may be named ${quote(END_STEP)}`);
    if (names.has(step.name)) onStep(`duplicate step name ${quote(step.name)}`);
    names.add(step.name);
    stepProblems(workflow.kind, step, onStep);
  }
  if (steps.length > 0) edgeProblems(steps, (i) => report(steps[i]?.name ?? null));
  startProblems(workflow.start, report(null));
  return problems;
}
