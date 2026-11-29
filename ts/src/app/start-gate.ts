import { nextStartProblems, startRuleProblems } from "#core";
import { Conflict } from "./errors.ts";
import { type MoveDeps, moveFacts } from "./move-actors.ts";
import { LODGE } from "./ports.ts";
import type { StartGate } from "./workflow-ports.ts";

export function workflowStartGate(deps: MoveDeps): StartGate {
  return {
    async beforeStart(start) {
      const { project, actor, task, step, depth, live } = start;
      const read = await moveFacts(deps, project, task.id);
      const chosen = read.workflow.steps.find((s) => s.name === step);
      if (chosen?.acts.kind !== "agent") return ["a step run needs an agent role"];
      const place =
        actor.kind === "agent" && actor.session
          ? (await deps.runs.runs(project)).find((r) => r.id === actor.session?.id)?.place
          : null;
      const problems = [
        ...startRuleProblems(
          read.workflow.start,
          { person: actor.kind === "person", role: place?.role ?? null },
          chosen.acts.role,
          depth,
          live,
        ),
      ];
      if (actor.kind === "agent" && actor.session === null)
        problems.push("a project token starts no step run");
      if (task.parent !== null) {
        const parent = await moveFacts(deps, project, task.parent);
        if (
          parent.facts.step.movesOn.kind !== "children-done" ||
          parent.facts.position.step === "done"
        )
          problems.push("a child's start waits until its parent reaches its children_done step");
        const siblings = read.tasks.filter((t) => t.parent === task.parent);
        for (const sibling of siblings.slice(
          0,
          siblings.findIndex((t) => t.id === task.id),
        )) {
          if ((await read.stores.positions.of(project, sibling.id))?.step !== "done")
            problems.push(`earlier sibling ${sibling.id} is not done`);
        }
      }
      return [...problems, ...nextStartProblems(read.workflow, read.facts, step)];
    },
    async started(start) {
      const read = await moveFacts(deps, start.project, start.task.id);
      if (read.facts.position.step === start.step) return;
      const problems = nextStartProblems(read.workflow, read.facts, start.step);
      if (problems.length) throw new Conflict(problems.join("; "));
      await read.stores.positions.move(
        start.project,
        LODGE,
        {
          task: start.task.id,
          from: read.facts.position.step,
          to: start.step,
          entry: 0,
          basis: "reported",
          by: "",
          at: "",
          reason: null,
          skipped: [],
          relayed: null,
          claims: [],
          rests: [],
          reverses: null,
        },
        null,
        null,
      );
    },
  };
}
