import { Button } from "../../parts/Button.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  // asks: the session waits for an answer; working: it reads the message when its turn is over.
  readonly state: "asks" | "working" | "idle";
  // The answers the session's question offers, each sent with one click.
  readonly options?: readonly string[] | undefined;
  readonly label?: string;
  readonly onSend: (text: string) => Promise<unknown>;
}
// The field the person writes to a live session in.
export function Composer({ state, options = [], label, onSend }: Props) {
  const action = useAction();
  return (
    <div class="composer">
      {options.length > 0 && (
        <fieldset class="button-row" aria-label="Answer with one of its options">
          {options.map((option) => (
            <Button
              key={option}
              disabled={action.pending}
              onClick={() => void action.run(() => onSend(option))}
            >
              {option}
            </Button>
          ))}
        </fieldset>
      )}
      <TextForm
        label={label ?? (state === "asks" ? "Your answer" : "Message")}
        submit="Send"
        primary
        action={action}
        placeholder={state === "working" ? "It reads this when its turn is over." : ""}
        onSubmit={onSend}
      />
      {action.error && <p class="error">{action.error}</p>}
    </div>
  );
}
