import { ChevronRight } from "lucide-preact";
import { type Session, sayTo, stopSession } from "../../api/sessions.ts";
import { Age } from "../../parts/Age.tsx";
import { Button } from "../../parts/Button.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { RunSteps, StepBar } from "../../parts/RunSteps.tsx";
import { useAction } from "../../parts/useAction.ts";
import { Composer } from "./Composer.tsx";
import { Conversation } from "./Conversation.tsx";
import { agentName, stateOf } from "./states.ts";

interface Props {
  readonly session: Session;
  readonly onChanged: () => void;
}
function Steps({ session }: { readonly session: Session }) {
  const done = session.steps.filter((step) => step.state === "done").length;
  return (
    <Fold name="steps" open={session.ended === null} class="session-steps">
      <summary>
        <ChevronRight size={14} aria-hidden="true" />
        Its steps
        <StepBar steps={session.steps} />
        <span>
          {done} of {session.steps.length}
        </span>
      </summary>
      <RunSteps steps={session.steps} />
    </Fold>
  );
}
// One session where it belongs, on its task or in the project chat: who runs it, its steps, the
// conversation with it, and, while it lives, what it is doing and a field to write to it.
export function SessionPanel({ session, onChanged }: Props) {
  const action = useAction();
  const state = stateOf(session);
  return (
    <div class="session-panel" data-tone={state.tone} id={session.id}>
      <p class="meta session-facts">
        <span class="kind" data-tone={state.tone}>
          <state.icon size={14} aria-hidden="true" />
          {state.title}
        </span>
        {agentName(session.agent)}
        {session.machine && ` on ${session.machine}`} · started <Age at={session.started} ago />
      </p>
      {session.steps.length > 0 && <Steps session={session} />}
      <Conversation
        project={session.project}
        agent={agentName(session.agent)}
        messages={session.messages}
      />
      {session.ended ? (
        <p class="meta">
          Ended <Age at={session.ended.at} ago />. {session.ended.why}
        </p>
      ) : (
        <>
          <p class="status-line" data-tone={state.tone} role="status">
            <state.icon size={13} aria-hidden="true" />
            {session.status}
            <Button
              variant="quiet"
              disabled={action.pending}
              onClick={() =>
                void action.run(async () => {
                  await stopSession(session.project, session.id);
                  onChanged();
                })
              }
            >
              Stop the session
            </Button>
          </p>
          <Composer
            state={session.state}
            options={session.state === "asks" ? session.messages.at(-1)?.options : undefined}
            onSend={async (text) => {
              await sayTo(session.project, session.id, text);
              onChanged();
            }}
          />
        </>
      )}
      {action.error && <p class="error">{action.error}</p>}
    </div>
  );
}
