import { Route } from "lucide-preact";
import { Link } from "wouter-preact";
import { runOf } from "../../../shared/run.ts";
import { pauseRun, resumeRun } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { count, listed } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { boardPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import type { ChatView } from "../chat/view.ts";
import { Decisions } from "./Decisions.tsx";
import { WaitsPanel } from "./WaitsPanel.tsx";
import { LEVEL_WORDS, taskName, taskWords, WAIT_LABELS } from "./words.ts";

interface Props {
  readonly chat: ChatView;
  // The part or subpart whose plan it is.
  readonly of: string;
  readonly onChanged: () => void;
}
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

// The planning of one part or subpart as it runs: its contract, plan, and shape of the code as one
// task each with how it stands, where the session waits for her, and its decisions.
export function RunCard({ chat, of, onChanged }: Props) {
  const { project, planning } = chat;
  const run = runOf(planning, of);
  const action = useAction("The planning was not paused or resumed");
  if (!run) return null;
  const { part } = run;
  const act = (what: (project: string, part: string) => Promise<unknown>) =>
    action.run(async () => {
      await what(project, part);
      onChanged();
    });
  // The points asked in this chat hold back the task the session works on.
  const open = chat.points.filter((point) => point.state === "open" && !point.waits).length;
  const working = chat.state === "working";
  return (
    <section class="run-card" id={`run-${of}`}>
      <header>
        <Route size={14} aria-hidden="true" />
        <strong>Planning “{run.name}”</strong>
      </header>
      <Memory at={`run/${of}`}>
        <Fold name="waits" class="run-waits">
          <summary>
            <span>
              {run.waits.length === 0
                ? "Waits for you only where it must"
                : `Waits for you at: ${listed(run.waits.map((level) => lower(WAIT_LABELS[level])))}`}
            </span>
            <span class="run-change">Change where it waits</span>
          </summary>
          <WaitsPanel
            key={run.waits.join()}
            project={project}
            part={part}
            waits={run.waits}
            onChanged={onChanged}
          />
        </Fold>
        <ol class="run-tasks">
          {run.tasks.map((task) => (
            <li key={`${task.level}/${task.of}`} data-state={task.state}>
              <span class="run-task-name">{LEVEL_WORDS[task.level]}:</span>{" "}
              {task.state === "doing" && open > 0
                ? `${count(open, "open point")}, asked below`
                : taskWords(task, working)}
              {task.proposal && (
                <>
                  {" "}
                  · <a href={`#${task.proposal}`}>Show the {lower(LEVEL_WORDS[task.level])}</a>
                </>
              )}
            </li>
          ))}
        </ol>
        {run.next === null ? (
          <p class="meta">
            This {run.of === run.part ? "part" : "subpart"} is fully planned.{" "}
            <Link href={boardPath(project)}>Open the roadmap</Link> to start building.
          </p>
        ) : run.paused ? (
          <p class="run-paused">
            <span>
              {run.last ? `Paused after the ${lower(taskName(run.last))}.` : "Paused."} Nothing
              runs.
            </span>
            <Button variant="primary" disabled={action.pending} onClick={() => void act(resumeRun)}>
              Resume
            </Button>
          </p>
        ) : (
          <p class="run-paused">
            <Button disabled={action.pending} onClick={() => void act(pauseRun)}>
              Pause after the current task
            </Button>
          </p>
        )}
        <Failure of={action} />
        {run.decisions > 0 && (
          <Fold name="decisions" class="run-decisions">
            <summary>{count(run.decisions, "decision")} the session made</summary>
            <Decisions project={project} planning={planning} of={of} onChanged={onChanged} />
          </Fold>
        )}
      </Memory>
    </section>
  );
}
