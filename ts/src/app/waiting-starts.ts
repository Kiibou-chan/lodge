import { oneLine, type Task } from "#core";
import type { MoveDeps } from "./move-actors.ts";
import { person as personActor } from "./ports.ts";
import { workflowStartGate } from "./start-gate.ts";
import type { StartItem, StartItems, StartWaitReason, TasksOf } from "./start-items.ts";
import { type WaitingItem, WaitingKind, type WaitingSource } from "./waiting-model.ts";

const REASONS: Readonly<Record<StartWaitReason, string>> = {
  "no-runner": "no runner of yours is online",
  held: "it is held for you",
};
function startItem(project: string, person: string, item: StartItem, task: Task): WaitingItem {
  const title = oneLine(task.title),
    by = item.starter === "person" ? person : item.starter,
    on = `a ${item.agent} session on ${task.id}${item.step ? ` for step ${item.step}` : ""}`;
  const common = {
    project,
    item: item.id,
    step: item.step,
    agent: item.agent,
    starter: item.starter,
    root: item.root,
    options: [],
    about: { id: task.id, title },
    task: { id: task.id, title, step: item.step ?? oneLine(task.step) },
    by,
    at: item.at,
  };
  const answer = (operation: string) => [
    { operation, fields: { project, item: item.id }, needs: [] },
  ];
  if (item.kind === "started" && item.session !== null)
    return {
      ...common,
      kind: WaitingKind.STARTED,
      session: item.session,
      question: `${by} started ${item.agent} session ${item.session} on ${task.id}; it runs, not yet confirmed by you`,
      answers: answer("start-confirm"),
    };
  const reason = item.reason ?? "held";
  return {
    ...common,
    kind: WaitingKind.START,
    reason,
    question: `${by} asks to start ${on}; ${REASONS[reason]}`,
    answers: [
      { operation: "start-accept", fields: { project, item: item.id }, needs: ["seen"] },
      ...answer("start-dismiss"),
    ],
  };
}
// A source that also lists the open start items that are for the person.
export function withStarts(
  source: WaitingSource,
  starts: Pick<StartItems, "open">,
  tasks: TasksOf,
  deps?: MoveDeps,
): WaitingSource {
  return {
    async waitingFor(project, person) {
      const items = (await starts.open(project)).filter((item) => item.person === person);
      const byId = new Map((items.length ? await tasks.tasks(project) : []).map((t) => [t.id, t]));
      const visible = await Promise.all(
        items.map(async (item) => {
          const task = byId.get(item.task);
          if (!task) return [];
          if (item.kind === "start" && item.step !== null && deps?.workflow) {
            const problems = await workflowStartGate(deps).beforeStart({
              project,
              actor: personActor(person),
              task,
              step: item.step,
              depth: 0,
              live: 0,
            });
            if (problems.length) return [];
          }
          return [startItem(project, person, item, task)];
        }),
      );
      return [...(await source.waitingFor(project, person)), ...visible.flat()];
    },
  };
}
