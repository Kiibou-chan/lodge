import type { TaskKind } from "./tasks.ts";
import type { Workflow } from "./workflow.ts";
import { parseWorkflow } from "./workflow-doc.ts";

const START = `start:
  may_start:
    coordinator: [task-coordinator, planner, reviewer, builder, rechecker]
    task-coordinator: [planner, reviewer, builder, rechecker]
  max_depth: 2
  max_live: 4
`;
export const DEFAULT_PLAN = `kind: plan
steps:
  - name: mock
    acts: owner
    gives: [mock]
    moves_on: go
  - name: plan
    acts: planner
    takes: [mock]
    gives: [plan]
  - name: plan-review
    acts: reviewer
    gives: [review]
    moves_on: {no_findings_above: minor}
    reviews: 2
    on_fail: plan-fix
    then: build
  - name: plan-fix
    acts: planner
    gives: [plan]
    then: plan-review
  - name: build
    acts: lodge
    moves_on: {check: children_done}
  - name: review
    acts: reviewer
    gives: [review]
    moves_on: {no_findings_above: minor}
    on_fail: fix
    then: merge
  - name: fix
    acts: builder
    gives: [report]
    then: review
  - name: merge
    acts: owner
    moves_on: go
${START}`;
export const DEFAULT_TASK = `kind: task
steps:
  - name: build
    acts: builder
    starts: lodge
    takes: [brief, plan, mock]
    gives: [report]
    checklist:
      - failing test seen
      - tests pass
      - {item: committed, check: commit}
      - {item: pushed, check: pushed}
  - name: review
    acts: reviewer
    gives: [review]
    moves_on: {no_findings_above: minor}
    on_fail: fix
    then: done
  - name: fix
    acts: builder
    gives: [report]
    then: recheck
  - name: recheck
    acts: rechecker
    gives: [review]
    moves_on: {no_findings_above: minor}
    on_fail: fix
${START}`;
export function defaultWorkflow(kind: TaskKind): Workflow {
  const parsed = parseWorkflow(kind === "plan" ? DEFAULT_PLAN : DEFAULT_TASK);
  if (Array.isArray(parsed)) throw new Error(`the default ${kind} workflow does not check`);
  return parsed as Workflow;
}
