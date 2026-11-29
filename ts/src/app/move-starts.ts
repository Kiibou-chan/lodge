import type { Positions } from "./workflow-ports.ts";

// Notify only after the move transaction commits; an act replay writes no new position.
export function movingStarts(
  positions: Positions,
  entered: (project: string, task: string) => Promise<unknown>,
): Positions {
  return {
    of: positions.of.bind(positions),
    all: positions.all.bind(positions),
    moves: positions.moves.bind(positions),
    restore: positions.restore.bind(positions),
    async move(project, ...args) {
      const result = await positions.move(project, ...args);
      if (result !== "already") await entered(project, result.task);
      return result;
    },
  };
}
