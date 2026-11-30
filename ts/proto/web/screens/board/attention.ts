import { CircleCheck, CirclePause, Flag, Hand, type LucideIcon, Play } from "lucide-preact";
import type { Task, TaskGroup } from "../../api/tasks.ts";
import type { WaitingItem } from "../../api/types.ts";
import { type Marks, marksOf } from "./marks.ts";
import type { Views } from "./steps.ts";

interface Level {
  readonly id: string;
  readonly title: string;
  readonly icon: LucideIcon;
  readonly tone: string | undefined;
  // Folded until the person unfolds it.
  readonly folded?: boolean;
}
// How much a plan or task needs a look, the most pressing first.
const LEVELS: readonly Level[] = [
  { id: "stuck", title: "Stuck or flagged", icon: Flag, tone: "flag" },
  { id: "waits", title: "Waiting for you", icon: Hand, tone: "question" },
  { id: "running", title: "A session is working on it", icon: Play, tone: "go" },
  { id: "idle", title: "Nobody is working on it", icon: CirclePause, tone: undefined },
  { id: "done", title: "Done", icon: CircleCheck, tone: undefined, folded: true },
];
const [STUCK, WAITS, RUNNING, IDLE, FINISHED] = LEVELS.keys();

function rankOf(task: Task, marks: Marks): number {
  if (task.state === "done") return FINISHED as number;
  if (marks.flags.length > 0) return STUCK as number;
  if (marks.waits > 0) return WAITS as number;
  return (marks.running !== null ? RUNNING : IDLE) as number;
}

// The plans and lone tasks by how much they need a look; a plan counts as its most pressing open
// child does. A level with none is left out.
export function byAttention(
  project: string,
  groups: readonly TaskGroup[],
  views: Views,
  waiting: readonly WaitingItem[],
) {
  const rank = (task: Task) => rankOf(task, marksOf(project, views.get(task.id), waiting));
  const ranked = groups.map((group) => ({
    group,
    rank:
      group.task.state === "done"
        ? (FINISHED as number)
        : Math.min(rank(group.task), ...group.children.filter((c) => c.state !== "done").map(rank)),
  }));
  return LEVELS.map((level, at) => ({
    level,
    groups: ranked.filter((each) => each.rank === at).map((each) => each.group),
  })).filter((each) => each.groups.length > 0);
}
