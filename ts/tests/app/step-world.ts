import type { StartGate, StepRunDeps, StepStart } from "#app";
import type { Acts, Step, StepPosition, Workflow } from "#core";

export const role = (name: string): Acts => ({ kind: "agent", role: name });
function step(name: string, acts: Acts, next: string, fields: Partial<Step> = {}): Step {
  return {
    name,
    acts,
    movesOn: { kind: "next" },
    reviews: 1,
    starts: "hand",
    runsOn: "any-runner",
    takes: [],
    gives: [],
    onFail: null,
    // biome-ignore lint/suspicious/noThenProperty: a step's then is the workflow's own field
    then: next,
    checklist: [],
    requires: "reported",
    ...fields,
  };
}
const findings = { kind: "findings", above: "minor" } as const;
// The default task workflow's shape, with an owner's sign-off step at the end.
const TASK_FLOW: Workflow = {
  kind: "task",
  steps: [
    step("build", role("builder"), "review"),
    step("review", role("reviewer"), "sign", { movesOn: findings, onFail: "fix" }),
    step("fix", role("builder"), "review"),
    step("sign", { kind: "person-role", role: "owner" }, "done", { movesOn: { kind: "go" } }),
  ],
  start: { mayStartRoles: {}, maxDepth: 2, maxLive: 4 },
};
export function at(task: string, name: string, entry = 1): StepPosition {
  return {
    task,
    kind: "task",
    step: name,
    entry,
    entries: { [name]: entry },
    since: "2026-10-29T09:30:00+01:00",
  };
}
// A project's workflow, positions, settings, and branch tips in memory, with a gate that records
// what it is asked and refuses with `refusals`.
export class StepWorld {
  workflow: Workflow | null = TASK_FLOW;
  readonly positions = new Map<string, StepPosition>();
  repository: string | null = "/srv/work";
  readonly tips = new Map<string, string>();
  readonly asked: StepStart[] = [];
  readonly started: { start: StepStart; run: string }[] = [];
  refusals: readonly string[] = [];
  tipFails = false;
  readonly gate: StartGate = {
    beforeStart: async (start) => {
      this.asked.push(start);
      return this.refusals;
    },
    started: async (start, run) => {
      this.started.push({ start, run });
    },
  };
  // Replace the step named with fields.
  change(name: string, fields: Partial<Step>): void {
    const flow = this.workflow ?? TASK_FLOW;
    this.workflow = {
      ...flow,
      steps: flow.steps.map((s) => (s.name === name ? { ...s, ...fields } : s)),
    };
  }
  deps(): StepRunDeps {
    return {
      gate: this.gate,
      workflow: {
        workflows: {
          current: async (project, kind) =>
            this.workflow === null || this.workflow.kind !== kind
              ? null
              : {
                  project,
                  version: 1,
                  text: "",
                  workflow: this.workflow,
                  by: "ada",
                  at: "2026-10-29T09:30:00+01:00",
                },
        },
        positions: { of: async (_project, task) => this.positions.get(task) ?? null },
        settings: {
          of: async () => ({
            repository: this.repository,
            remote: "origin",
            base: "main",
            silentAfter: 30,
            seq: 1,
          }),
        },
      },
      facts: {
        tip: async (_repository, branch) => {
          if (this.tipFails) throw new Error(`no clone holds ${branch}`);
          return this.tips.get(branch) ?? null;
        },
      },
    };
  }
}
