import { openSession, type Session } from "../../api/sessions.ts";
import { Button } from "../../parts/Button.tsx";
import { BriefReader } from "../../parts/brief/BriefReader.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useForget, useRemembered } from "../../parts/Memory.tsx";
import { useAction } from "../../parts/useAction.ts";
import { AGENT_CHOICES } from "./states.ts";

interface Props {
  readonly project: string;
  // The task the session works on, or null for a project chat.
  readonly task: Session["task"];
  readonly onOpened: () => void;
}
// Starts a session: on a task, which hands it the task's brief, or on the project as a chat.
export function StartSession({ project, task, onOpened }: Props) {
  const [agent, setAgent] = useRemembered("agent", AGENT_CHOICES[0]?.id ?? "");
  const [text, setText] = useRemembered("text", "");
  const forget = useForget();
  const action = useAction("The session was not started");
  const open = () =>
    action.run(async () => {
      await openSession({ project, task, agent, text: text.trim() });
      forget();
      onOpened();
    });
  return (
    <div class="start-session">
      <fieldset class="segments">
        <legend class="label">Agent</legend>
        {AGENT_CHOICES.map((choice) => (
          <button
            key={choice.id}
            type="button"
            class={choice.id === agent ? "on" : undefined}
            aria-pressed={choice.id === agent}
            onClick={() => setAgent(choice.id)}
          >
            {choice.label}
          </button>
        ))}
      </fieldset>
      <label>
        <span class="label">{task ? "Note for the session (optional)" : "Your first message"}</span>
        <textarea rows={3} value={text} onInput={(event) => setText(event.currentTarget.value)} />
      </label>
      {task ? (
        <BriefReader
          project={project}
          task={task.id}
          label="Read the brief for this session"
          action={action}
          then={() => (
            <Button variant="primary" disabled={action.pending} onClick={() => void open()}>
              Start the session
            </Button>
          )}
        />
      ) : (
        <Button
          variant="primary"
          disabled={action.pending || text.trim() === ""}
          onClick={() => void open()}
        >
          Start the chat
        </Button>
      )}
      <Failure of={action} />
    </div>
  );
}
