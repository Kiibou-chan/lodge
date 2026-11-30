import type { TaskView } from "../../api/tasks.ts";
import type { WaitingItem } from "../../api/types.ts";

// What the overview says about a task beyond its step.
export interface Marks {
  // How many items of the waiting list are about the task and need the person.
  readonly waits: number;
  // What the task's running session last said it is doing, or null with none running.
  readonly running: string | null;
  readonly flags: readonly string[];
}

const flagWords = (flag: TaskView["flags"][number]) =>
  flag.kind === "silent" ? "A session is silent" : `Fix round ${flag.round} at ${flag.step}`;

export function marksOf(
  project: string,
  view: TaskView | undefined,
  waiting: readonly WaitingItem[],
): Marks {
  const about = waiting.filter(
    (item) => item.project === project && item.task?.id === view?.task.id,
  );
  const live = view?.sessions.filter((session) => session.ended === null).at(-1);
  return {
    waits: about.filter((item) => item.kind !== "started" && item.kind !== "flag").length,
    running: live ? (live.status ?? `${live.agent} is working`) : null,
    flags: [
      ...(view?.flags ?? []).map(flagWords),
      ...about.flatMap((item) => (item.kind === "flag" ? item.flags.map(flagWords) : [])),
    ],
  };
}

export const isQuiet = (marks: Marks) =>
  marks.waits === 0 && marks.running === null && marks.flags.length === 0;
