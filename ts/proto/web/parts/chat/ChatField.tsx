import { ArrowUp, Square } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { Failure } from "../Failure.tsx";
import { useRemembered } from "../Memory.tsx";
import { useAction } from "../useAction.ts";

// The field grows with what is written up to this many lines, then scrolls.
const MAX_LINES = 8;

interface Props {
  // Who reads the message, for the field's placeholder; or the placeholder itself.
  readonly who?: string;
  readonly placeholder?: string;
  // Leaves out the line that names the keys, where the field is one of many on a page.
  readonly quiet?: boolean;
  // Controls that stand beside Send, such as resolving the thread the field replies in.
  readonly beside?: ComponentChildren;
  // Whether a turn runs; with an empty field the send button then stops it, and so does Esc.
  readonly working: boolean;
  readonly onSend: (text: string) => Promise<unknown>;
  readonly onStop?: (() => Promise<unknown>) | undefined;
  // What goes with the next message, drawn above the words.
  readonly above?: ComponentChildren;
}
// The field the person writes to a session in. Enter sends, Shift+Enter starts a new line, and
// what is written stays until it is sent.
export function ChatField({
  who,
  placeholder,
  quiet,
  beside,
  working,
  onSend,
  onStop,
  above,
}: Props) {
  const label = placeholder ?? `Message ${who}`;
  const [text, setText] = useRemembered("draft/chat", "");
  const action = useAction("The message was not sent and is back in the field");
  const input = useRef<HTMLTextAreaElement>(null);
  const ready = text.trim() !== "";
  const stops = working && !ready && onStop !== undefined;
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = "auto";
    const line = Number.parseFloat(getComputedStyle(field).lineHeight);
    const most = line * MAX_LINES;
    field.style.height = `${Math.min(field.scrollHeight, most)}px`;
    field.classList.toggle("overflowing", field.scrollHeight > most);
  }, [text]);
  const send = () => {
    if (!ready || action.pending) return;
    const words = text.trim();
    setText("");
    void action.run(async () => {
      try {
        await onSend(words);
      } catch (error) {
        // What could not be sent goes back into the field.
        setText(words);
        throw error;
      }
    });
  };
  const stop = () => void action.run(async () => onStop?.());
  return (
    <div class="chat-row">
      <div class="chat-field">
        {above}
        <textarea
          ref={input}
          rows={1}
          value={text}
          placeholder={label}
          aria-label={label}
          onInput={(event) => setText(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send();
            } else if (event.key === "Escape" && working && onStop) {
              event.preventDefault();
              stop();
            }
          }}
        />
        {beside}
        <button
          type="button"
          class={`chat-send${ready || stops ? " ready" : ""}`}
          title={stops ? "Stop the reply (Esc)" : "Send (Enter)"}
          aria-label={stops ? "Stop the reply" : "Send"}
          disabled={action.pending}
          onClick={stops ? stop : send}
        >
          {stops ? <Square size={11} fill="currentColor" /> : <ArrowUp size={16} />}
        </button>
      </div>
      {!quiet && (
        <p class="chat-keys">
          Send <kbd>Enter</kbd> · New line <kbd>Shift</kbd>+<kbd>Enter</kbd>
          {onStop && (
            <>
              {" "}
              · Stop <kbd>Esc</kbd>
            </>
          )}
        </p>
      )}
      <Failure of={action} />
    </div>
  );
}
