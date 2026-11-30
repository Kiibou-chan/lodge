import type { Tasks } from "./tasks.ts";
import type { Positions, Workflows } from "./workflow-ports.ts";

// Notify only after the move transaction commits; an act replay writes no new position.
export function movingStarts(
  positions: Positions,
  entered: (project: string, task: string, restored?: boolean) => Promise<unknown>,
): Positions {
  return {
    of: positions.of.bind(positions),
    all: positions.all.bind(positions),
    moves: positions.moves.bind(positions),
    async restore(project, ...args) {
      const result = await positions.restore(project, ...args);
      if (result !== "already") await entered(project, result.task, true);
      return result;
    },
    async move(project, ...args) {
      const result = await positions.move(project, ...args);
      if (result !== "already") await entered(project, result.task);
      return result;
    },
  };
}

// Placements become visible to the dispatcher only after their write has committed.
export function startingWrites(
  tasks: Tasks,
  workflows: Workflows,
  positions: Positions,
  entered: (project: string, task: string) => Promise<unknown>,
) {
  const placed = async (project: string, before: Awaited<ReturnType<Positions["all"]>>) => {
    const previous = new Map(before.map((p) => [p.task, p]));
    for (const position of await positions.all(project)) {
      const old = previous.get(position.task);
      if (!old || old.step !== position.step || old.entry !== position.entry)
        await entered(project, position.task);
    }
  };
  return {
    tasks: {
      tasks: tasks.tasks.bind(tasks),
      creator: tasks.creator.bind(tasks),
      async change(project, actor, change) {
        const task = await tasks.change(project, actor, change);
        if (change.change === "created") await entered(project, task.id);
        return task;
      },
    } satisfies Tasks,
    workflows: {
      preview: workflows.preview.bind(workflows),
      current: workflows.current.bind(workflows),
      history: workflows.history.bind(workflows),
      async set(project, ...args) {
        const before = await positions.all(project);
        const result = await workflows.set(project, ...args);
        if (result !== "already") await placed(project, before);
        return result;
      },
      async adoptMany(project, ...args) {
        const before = await positions.all(project);
        const result = await workflows.adoptMany(project, ...args);
        if (result !== "already") await placed(project, before);
        return result;
      },
    } satisfies Workflows,
  };
}
