import { agent, type MoveDeps, person } from "#app";
import type { Workflow } from "#core";
import { SqliteArtefacts, SqliteRuns, taskPlace } from "#store";
import { adopted, created, heldAct, stamp, workflowOf } from "../store/workflow-support.ts";

export const AUTHOR = person("author");
export const BUILDER = agent("builder");
export async function movesWorld() {
  const w = await adopted(["build", "review", "fix", "sign"]);
  const base = workflowOf("task", ["build", "review", "fix", "sign"]);
  const flow: Workflow = {
    ...base,
    steps: base.steps.map((s) => ({
      ...s,
      acts: { kind: "agent", role: s.name === "review" ? "reviewer" : "builder" },
      movesOn: { kind: "go" },
      onFail: "fix",
    })),
  };
  await w.workflows.set("storage", AUTHOR, "flow", flow, {}, null);
  await w.create(created("k-parent", "plan"));
  await w.create(created("k-child0", "task", "k-parent"));
  const parent = workflowOf("plan", ["children", "sign"]);
  await w.workflows.set(
    "storage",
    AUTHOR,
    "parent",
    {
      ...parent,
      steps: parent.steps.map((s) => ({
        ...s,
        movesOn: s.name === "children" ? { kind: "children-done" } : { kind: "go" },
      })),
    },
    {},
    null,
  );
  const runs = new SqliteRuns(w.database, w.clock);
  const artefacts = new SqliteArtefacts(w.database, w.clock, taskPlace);
  const deps: MoveDeps = {
    workflow: w,
    tasks: w.tasks,
    projects: w.projects,
    runs,
    artefacts,
    clock: w.clock,
  };
  const relay = async () => stamp(await heldAct(w), "act-applied", "open");
  return { ...w, deps, relay, runs, artefacts };
}
