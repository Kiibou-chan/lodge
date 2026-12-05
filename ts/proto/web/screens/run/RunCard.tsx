import { runOf } from "../../../shared/run.ts";
import { pauseRun, resumeRun } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { listed } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { useAction } from "../../parts/useAction.ts";
import type { ChatView } from "../chat/view.ts";
import { WaitsPanel } from "./WaitsPanel.tsx";
import { taskName, WAIT_LABELS } from "./words.ts";

interface Props {
  readonly chat: ChatView;
  // The part or subpart whose plan it is.
  readonly of: string;
  readonly onChanged: () => void;
}
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

// What she sets about the planning of one part or subpart, at the head of its chat: where the
// session waits for her, and a pause after the task it works on.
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
  return (
    <section class="run-card" id={`run-${of}`}>
      <Memory at={`run/${of}`}>
        <Fold name="waits" class="run-waits">
          <summary>
            <span>
              {run.waits.length === 0
                ? "Asks for your approval only where it must"
                : `Asks for your approval at: ${listed(run.waits.map((level) => lower(WAIT_LABELS[level])))}`}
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
        {run.next === null ? null : run.paused ? (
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
      </Memory>
    </section>
  );
}
