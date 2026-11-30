import { effectiveBasis, oneLine, type Step, type Task } from "#core";
import { Forbidden } from "./errors.ts";
import { type MoveDeps, moveActor } from "./move-actors.ts";
import { person, Role } from "./ports.ts";
import { taskFlags } from "./task-flags.ts";
import { WaitingKind, type WaitingSource } from "./waiting-model.ts";

function recipient(step: Step, task: Task, members: ReadonlyMap<string, Role>): string | null {
  if (step.acts.kind === "person") return members.has(step.acts.name) ? step.acts.name : null;
  if (task.assignee !== null && members.has(task.assignee)) return task.assignee;
  return [...members].find(([, role]) => role === Role.OWNER)?.[0] ?? null;
}
// Workflow waits are computed from current placements; reading them writes nothing.
export function withSteps(source: WaitingSource, deps: MoveDeps): WaitingSource {
  return {
    async waitingFor(project, who) {
      const items = [...(await source.waitingFor(project, who))];
      const stores = deps.workflow;
      if (!stores) return items;
      const members = await deps.projects.members(project);
      if (!members.has(who)) return items;
      const flags = await taskFlags(deps, project);
      const history = await deps.projects.storeFor(project, person(who)).actHistory();
      for (const task of await deps.tasks.tasks(project)) {
        const position = await stores.positions.of(project, task.id);
        const flow = await stores.workflows.current(project, task.kind);
        const step =
          flow?.workflow.steps.find((s) => s.name === position?.step) ??
          (position?.step === "done" ? flow?.workflow.steps.at(-1) : undefined);
        if (!position || !step) continue;
        const needsGo =
          position.step !== "done" && task.state !== "done" && step.movesOn.kind === "go";
        const target = recipient(step, task, members);
        let goPerson = target;
        if (needsGo) {
          try {
            if (target === null) throw new Forbidden("no recipient");
            await moveActor(deps, project, person(target), task, step.acts);
          } catch (error) {
            if (!(error instanceof Forbidden)) throw error;
            goPerson = [...members].find(([, role]) => role === Role.OWNER)?.[0] ?? null;
          }
        }
        if (target !== who && goPerson !== who) continue;
        const last = (await stores.positions.moves(project, task.id)).at(-1);
        const basis = last
          ? effectiveBasis(
              last,
              history.find((h) => h.seq === last.relayed)?.state ?? null,
              await stores.claims.of(project, task.id),
            )
          : null;
        const common = {
          project,
          options: [],
          about: { id: task.id, title: oneLine(task.title) },
          task: { id: task.id, title: oneLine(task.title), step: position.step },
          by: last?.by ?? task.by,
          at: position.since,
          basis,
          relayed: last?.relayed ?? null,
        };
        if (needsGo && goPerson === who)
          items.push({
            ...common,
            kind: WaitingKind.GO,
            question: `${oneLine(task.title)} needs a go at ${step.name}`,
            answers: [
              { operation: "go", fields: { project, task: task.id }, needs: [] },
              {
                operation: "back",
                fields: { project, task: task.id },
                needs: step.onFail === null ? ["reason", "target"] : ["reason"],
              },
            ],
          });
        const rounds =
          flags.find((f) => f.task === task.id)?.flags.filter((f) => f.kind === "fix-round") ?? [];
        if (rounds.length && target === who)
          items.push({
            ...common,
            kind: WaitingKind.FLAG,
            flags: rounds,
            answers: [],
            question: rounds
              .map(
                (f) =>
                  `${oneLine(task.title)}: ${f.kind === "fix-round" ? `${f.step} fix round ${f.round}` : ""}`,
              )
              .join("; "),
          });
      }
      return items;
    },
  };
}
