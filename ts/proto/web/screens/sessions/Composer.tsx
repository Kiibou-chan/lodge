import { type Session, sayTo } from "../../api/sessions.ts";
import { Button } from "../../parts/Button.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  readonly session: Session;
  readonly onSent: () => void;
}
// The field the person writes to a live session in; a question's options answer it with one click.
export function Composer({ session, onSent }: Props) {
  const action = useAction();
  const send = async (text: string) => {
    await sayTo(session.project, session.id, text);
    onSent();
  };
  const options = session.state === "asks" ? (session.messages.at(-1)?.options ?? []) : [];
  return (
    <div class="composer">
      {options.length > 0 && (
        <fieldset class="button-row" aria-label="Answer with one of its options">
          {options.map((option) => (
            <Button
              key={option}
              disabled={action.pending}
              onClick={() => void action.run(() => send(option))}
            >
              {option}
            </Button>
          ))}
        </fieldset>
      )}
      <TextForm
        label={session.state === "asks" ? "Your answer" : "Message"}
        submit="Send"
        primary
        action={action}
        placeholder={session.state === "working" ? "It reads this when its turn is over." : ""}
        onSubmit={send}
      />
      {action.error && <p class="error">{action.error}</p>}
    </div>
  );
}
