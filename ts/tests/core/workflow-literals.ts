import type {
  Basis,
  ClaimCheck,
  ReviewVersion,
  Severity,
  Step,
  StepPosition,
  TaskFacts,
  Workflow,
} from "#core";

function step(name: string, onPass: string, more: Partial<Step> = {}): Step {
  return {
    name,
    acts: { kind: "lodge" },
    movesOn: { kind: "next" },
    reviews: 1,
    starts: "hand",
    runsOn: "any-runner",
    takes: [],
    gives: [],
    onFail: null,
    onPass,
    checklist: [],
    requires: "reported",
    ...more,
  };
}
const START = {
  mayStartRoles: {
    coordinator: ["task-coordinator", "planner", "reviewer", "builder", "rechecker"],
    "task-coordinator": ["planner", "reviewer", "builder", "rechecker"],
  },
  maxDepth: 2,
  maxLive: 4,
};
export const PLAN: Workflow = {
  kind: "plan",
  start: START,
  steps: [
    step("mock", "plan", {
      acts: { kind: "person-role", role: "owner" },
      gives: ["mock"],
      movesOn: { kind: "go" },
    }),
    step("plan", "plan-review", {
      acts: { kind: "agent", role: "planner" },
      takes: ["mock"],
      gives: ["plan"],
    }),
    step("plan-review", "build", {
      acts: { kind: "agent", role: "reviewer" },
      gives: ["review"],
      movesOn: { kind: "findings", above: "minor" },
      reviews: 2,
      onFail: "plan-fix",
    }),
    step("plan-fix", "plan-review", { acts: { kind: "agent", role: "planner" }, gives: ["plan"] }),
    step("build", "review", { movesOn: { kind: "children-done" } }),
    step("review", "merge", {
      acts: { kind: "agent", role: "reviewer" },
      gives: ["review"],
      movesOn: { kind: "findings", above: "minor" },
      onFail: "fix",
    }),
    step("fix", "review", { acts: { kind: "agent", role: "builder" }, gives: ["report"] }),
    step("merge", "done", {
      acts: { kind: "person-role", role: "owner" },
      movesOn: { kind: "go" },
    }),
  ],
};
export const TASK: Workflow = {
  kind: "task",
  start: START,
  steps: [
    step("build", "review", {
      acts: { kind: "agent", role: "builder" },
      starts: "lodge",
      takes: ["brief", "plan", "mock"],
      gives: ["report"],
      checklist: [
        { item: "failing test seen", check: null },
        { item: "tests pass", check: null },
        { item: "committed", check: "commit" },
        { item: "pushed", check: "pushed" },
      ],
    }),
    step("review", "done", {
      acts: { kind: "agent", role: "reviewer" },
      gives: ["review"],
      movesOn: { kind: "findings", above: "minor" },
      onFail: "fix",
    }),
    step("fix", "recheck", { acts: { kind: "agent", role: "builder" }, gives: ["report"] }),
    step("recheck", "done", {
      acts: { kind: "agent", role: "rechecker" },
      gives: ["review"],
      movesOn: { kind: "findings", above: "minor" },
      onFail: "fix",
    }),
  ],
};
export function at(
  task: string,
  name: string,
  entry = 1,
  kind: "plan" | "task" = "task",
): StepPosition {
  return {
    task,
    kind,
    step: name,
    entry,
    entries: { [name]: entry },
    since: "2026-11-28T10:00:00+00:00",
  };
}
export function facts(
  workflow: Workflow,
  position: StepPosition,
  more: Partial<TaskFacts> = {},
): TaskFacts {
  const current = workflow.steps.find((s) => s.name === position.step) ?? workflow.steps[0];
  if (!current) throw new Error("empty workflow");
  return {
    position,
    step: current,
    reviews: [],
    gives: new Set(),
    checks: [],
    children: [],
    ...more,
  };
}
export function review(
  version: number,
  position: StepPosition,
  severities: readonly Severity[],
  role = "reviewer",
): ReviewVersion {
  return {
    version,
    step: position.step,
    entry: position.entry,
    uploader: { run: `r-${version}`, role, step: position.step, entry: position.entry },
    findings: severities.map((severity) => ({ severity, text: `a ${severity} finding` })),
  };
}
export function child(step: string, lastMove: number | null, lastBasis: Basis | null) {
  return { position: at(`t-${lastMove ?? 0}`, step), lastMove, lastBasis };
}
export function confirmed(
  position: StepPosition,
  item: string,
  kind: ClaimCheck["kind"],
  seq = 1,
): ClaimCheck {
  return {
    seq,
    task: position.task,
    step: position.step,
    entry: position.entry,
    item,
    kind,
    outcome: "confirmed",
    reason: "",
    settings: 1,
    withdrawn: false,
    at: "2026-11-28T11:00:00+00:00",
  };
}
