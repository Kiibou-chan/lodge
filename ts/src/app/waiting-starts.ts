import { oneLine, type Task } from "#core";
import type { StartItem, StartItems, StartWaitReason, TasksOf } from "./start-items.ts";
import { type WaitingItem, WaitingKind, type WaitingSource } from "./waiting-across.ts";

const REASONS: Readonly<Record<StartWaitReason, string>> = {
  "no-runner": "no runner of yours is online",
  held: "it is held for you",
};
function startItem(project: string, person: string, item: StartItem, task: Task): WaitingItem {
  const title = oneLine(task.title),
    by = item.starter === "person" ? person : item.starter,
    on = `a ${item.agent} session on ${task.id}`;
  const common = {
    project,
    item: item.id,
    agent: item.agent,
    starter: item.starter,
    root: item.root,
    options: [],
    about: { id: task.id, title },
    task: { id: task.id, title, step: oneLine(task.step) },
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
    answers: answer("start-dismiss"),
  };
}
// A source that also lists the open start items of tasks assigned to the person.
export function withStarts(
  source: WaitingSource,
  starts: Pick<StartItems, "open">,
  tasks: TasksOf,
): WaitingSource {
  return {
    async waitingFor(project, person) {
      const items = await starts.open(project);
      const assigned = new Map(
        (items.length ? await tasks.tasks(project) : [])
          .filter((t) => t.assignee === person)
          .map((t) => [t.id, t]),
      );
      return [
        ...(await source.waitingFor(project, person)),
        ...items.flatMap((item) => {
          const task = assigned.get(item.task);
          return task ? [startItem(project, person, item, task)] : [];
        }),
      ];
    },
  };
}
