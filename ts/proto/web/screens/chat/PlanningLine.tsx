import { Route } from "lucide-preact";
import { Link } from "wouter-preact";
import { type RunTask, runOf } from "../../../shared/run.ts";
import { count } from "../../parts/count.ts";
import { planningPath, planPagePath } from "../../parts/taskPaths.ts";
import { taskWords } from "../run/words.ts";
import type { ChatView } from "./view.ts";

// How the task a plan is at stands, as the end of a sentence about it.
const STANDS: Readonly<Record<RunTask["state"], (task: RunTask, working: boolean) => string>> = {
  todo: () => "is not started",
  held: (task) => taskWords(task),
  doing: (_task, working) =>
    working ? "is being worked out now" : "is not finished, and no session works on it",
  waits: () => "waits for you",
  done: () => "is done",
};

// Where the planning of a part is, in the project's chat: it runs in a chat of its own.
export function PlanningLine({ chat, part }: { readonly chat: ChatView; readonly part: string }) {
  const run = runOf(chat.planning, part);
  if (!run) return null;
  const working = chat.threads[part] !== undefined;
  const asked = chat.askedIn.get(part) ?? 0;
  const level = run.next?.level === "shape" ? "shape of the code" : run.next?.level;
  return (
    <p class="planning-line">
      <Route size={14} aria-hidden="true" />{" "}
      {run.next === null
        ? `“${run.name}” is fully planned.`
        : `“${run.name}” is planned in its own chat. ${
            asked > 0 && !working
              ? `It waits for your answer to ${count(asked, "open point")}.`
              : `Its ${level} ${STANDS[run.next.state](run.next, working)}.`
          }`}{" "}
      <Link href={planningPath(chat.project, part)}>Open planning</Link> ·{" "}
      <Link href={planPagePath(chat.project, part)}>Open the plan</Link>
    </p>
  );
}
