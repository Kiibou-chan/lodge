import { ChevronRight } from "lucide-preact";
import { type Session, sayTo, stopSession } from "../../api/sessions.ts";
import { Age } from "../../parts/Age.tsx";
import { Button } from "../../parts/Button.tsx";
import { ChatField } from "../../parts/chat/ChatField.tsx";
import { Working } from "../../parts/chat/Entry.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { RunSteps, StepBar } from "../../parts/RunSteps.tsx";
import { useAction } from "../../parts/useAction.ts";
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
        Checklist
        <StepBar steps={session.steps} />
        <span>
          {done} of {count(session.steps.length, "step")} done
        </span>
      </summary>
      <RunSteps steps={session.steps} />
    </Fold>
  );
}
// One session where it belongs, on its task or in the project chat: who runs it, its steps, the
// conversation with it, and, while it lives, what it is doing and a field to write to it.
export function SessionPanel({ session, onChanged }: Props) {
  const action = useAction("The session was not stopped");
  const state = stateOf(session);
  const options = session.state === "asks" ? (session.messages.at(-1)?.options ?? []) : [];
  const say = async (text: string) => {
    await sayTo(session.project, session.id, text);
    onChanged();
  };
  const end = () =>
    action.run(async () => {
      await stopSession(session.project, session.id);
      onChanged();
    });
  return (
    <div class="session-panel" data-tone={state.tone} id={session.id}>
      <p class="meta session-facts">
        <span class="kind" data-tone={state.tone}>
          <state.icon size={14} aria-hidden="true" />
          {state.title}
        </span>
        {session.state !== "working" && session.ended === null && session.status}
        <span>
          {agentName(session.agent)}
          {session.machine && ` on ${session.machine}`} · started <Age at={session.started} ago />
        </span>
        {session.ended === null && (
          <Button variant="quiet" disabled={action.pending} onClick={() => void end()}>
            Stop the session
          </Button>
        )}
      </p>
      {session.steps.length > 0 && <Steps session={session} />}
      <Conversation project={session.project} messages={session.messages} />
      {session.ended ? (
        <p class="meta">
          Ended <Age at={session.ended.at} ago />. {session.ended.why}
        </p>
      ) : (
        <>
          {session.state === "working" && <Working text={session.status} />}
          {options.length > 0 && (
            <fieldset class="button-row" aria-label="Answer with one of its options">
              {options.map((option) => (
                <Button key={option} disabled={action.pending} onClick={() => void say(option)}>
                  {option}
                </Button>
              ))}
            </fieldset>
          )}
          <ChatField
            who={agentName(session.agent)}
            working={session.state === "working"}
            onSend={say}
          />
        </>
      )}
      <Failure of={action} />
    </div>
  );
}
