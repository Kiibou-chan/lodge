import type { ClaimCheck, StepMove } from "#core";
import { PLAN, world } from "./brief-world.ts";
import { FixedClock } from "./fakes.ts";
import { at, StepWorld } from "./step-world.ts";

export async function stepsWorld() {
  const w = await world();
  const step = new StepWorld();
  if (step.workflow) step.workflow = { ...step.workflow, kind: "plan" };
  step.positions.set(PLAN, { ...at(PLAN, "build"), kind: "plan" });
  step.change("build", {
    takes: ["mock"],
    gives: ["report"],
    checklist: [
      { item: "committed", check: "commit" },
      { item: "read it", check: null },
    ],
  });
  const checks: ClaimCheck[] = [];
  const moves: (StepMove & { seq: number })[] = [];
  const base = step.deps().workflow;
  if (!base) throw new Error("fixture has workflow ports");
  const runs = await w.ports.runs.runs("work");
  const ports = {
    ...w.ports,
    clock: new FixedClock(),
    workflow: {
      ...base,
      positions: { ...base.positions, moves: async () => moves },
      claims: { of: async () => checks },
    },
    runs: {
      ...w.ports.runs,
      runs: async () =>
        runs.map((r) => ({
          ...r,
          stamp: { step: "build", entry: 1 },
          steps: [{ text: "committed", state: "done", commit: "abcdef1" }],
        })),
      history: w.ports.runs.history.bind(w.ports.runs),
    },
  };
  return { ...w, ports, step, checks, moves };
}
