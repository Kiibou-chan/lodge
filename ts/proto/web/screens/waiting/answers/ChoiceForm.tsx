import { Button } from "../../../parts/Button.tsx";
import { useForget, useRemembered } from "../../../parts/Memory.tsx";
import type { Action } from "../../../parts/useAction.ts";

export interface Option {
  readonly label: string;
  // What choosing it means, when the asker said so.
  readonly text: string | null;
}
interface Props {
  readonly options: readonly Option[];
  // The place of the option the asker recommends, and why; null when none is recommended.
  readonly recommended: { readonly at: number; readonly reason: string } | null;
  readonly action: Action;
  readonly onAnswer: (text: string) => Promise<unknown>;
}
const letter = (index: number) => String.fromCharCode(65 + index);

// A question asked as a choice: one option is picked, a note may go with it, and words of her own
// answer it without any option.
export function ChoiceForm({ options, recommended, action, onAnswer }: Props) {
  const [picked, setPicked] = useRemembered<number | null>("choice/picked", null);
  const [note, setNote] = useRemembered("choice/note", "");
  const forget = useForget();
  const words = note.trim();
  const answer = () => {
    const option = picked === null ? null : options[picked];
    const chosen = option ? `${letter(picked ?? 0)}: ${option.label}` : "";
    return [chosen, words].filter(Boolean).join("\n");
  };
  return (
    <form
      class="choice"
      onSubmit={(event) => {
        event.preventDefault();
        if (answer() === "") return;
        void action.run(async () => {
          await onAnswer(answer());
          forget();
        });
      }}
    >
      <fieldset>
        <legend>Choose one</legend>
        {options.map((option, index) => (
          <label key={option.label} class={`choice-option${picked === index ? " on" : ""}`}>
            <input
              type="radio"
              name="choice"
              checked={picked === index}
              onChange={() => setPicked(index)}
            />
            <span class="choice-letter">{letter(index)}</span>
            <span class="choice-text">
              <span class="choice-head">
                <strong>{option.label}</strong>
                {recommended?.at === index && <span class="status">recommended</span>}
              </span>
              {option.text && <span>{option.text}</span>}
              {recommended?.at === index && <span class="meta">{recommended.reason}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <label>
        <span class="label">
          {picked === null ? "Or answer in your words" : "A note with it, if you like"}
        </span>
        <textarea rows={2} value={note} onInput={(event) => setNote(event.currentTarget.value)} />
      </label>
      <Button type="submit" variant="primary" disabled={action.pending || answer() === ""}>
        {picked === null ? "Reply" : `Answer ${letter(picked)}`}
      </Button>
    </form>
  );
}
