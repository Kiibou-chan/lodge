import { Undo2 } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

const WORDS = {
  message: {
    back: "Go back to before this message",
    returns: "Your message returns to the message field.",
  },
  answers: {
    back: "Go back to before these answers",
    returns: "Your answers return to the form.",
  },
} as const;

interface Props {
  // Takes the chat back to just before this entry; absent where it cannot go back that far.
  readonly onRewind?: (() => Promise<unknown>) | undefined;
  // What the entry is: a message, or answers to open points.
  readonly what?: keyof typeof WORDS;
  readonly children: ComponentChildren;
}
// Something the person sent, with the way back to just before it. Going back removes what came
// after, so it asks first.
export function OwnEntry({ onRewind, what = "message", children }: Props) {
  const words = WORDS[what];
  const [asking, setAsking] = useState(false);
  const action = useAction("The chat did not go back");
  return (
    <div class="own-entry">
      <div class="own-entry-row">
        {onRewind && (
          <button
            type="button"
            class="rewind"
            title={words.back}
            aria-label={words.back}
            aria-expanded={asking}
            onClick={() => setAsking(!asking)}
          >
            <Undo2 size={14} aria-hidden="true" />
          </button>
        )}
        {children}
      </div>
      {asking && onRewind && (
        <div class="rewind-ask">
          <p>
            {words.back}? Everything after is removed from the chat, with what the session recorded
            since. {words.returns}
          </p>
          <span class="button-row">
            <Button
              variant="primary"
              disabled={action.pending}
              onClick={() => void action.run(onRewind)}
            >
              Go back
            </Button>
            <Button disabled={action.pending} onClick={() => setAsking(false)}>
              Keep the chat
            </Button>
          </span>
          <Failure of={action} />
        </div>
      )}
    </div>
  );
}
