import { useState } from "preact/hooks";
import { takeUpAgain } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  readonly project: string;
  readonly part: string;
  // The round the part would start.
  readonly round: number;
  // What the thing taken up is called: part, or stage of a rework.
  readonly noun: string;
  readonly onChanged: () => void;
}
// Takes a built part up again: what the new round is for, in the author's words, starts its
// planning from what is built. A wholly new feature is a part of its own instead.
export function AgainForm({ project, part, round, noun, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const action = useAction("The new round did not start");
  if (!open)
    return (
      <div class="button-row part-again">
        <Button onClick={() => setOpen(true)}>Start a new round of this {noun}</Button>
      </div>
    );
  return (
    <form
      class="part-form part-again"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() === "") return;
        void action.run(async () => {
          await takeUpAgain(project, part, text.trim());
          setOpen(false);
          setText("");
          onChanged();
        });
      }}
    >
      <label>
        <span class="label">What round {round} changes or adds</span>
        <textarea
          // biome-ignore lint/a11y/noAutofocus: the form opens on the person's own click.
          autoFocus
          rows={3}
          value={text}
          placeholder="What should change, in your words…"
          onInput={(event) => setText(event.currentTarget.value)}
        />
      </label>
      <p class="meta">
        The round starts from the built contract, plan, and shape of the code, and covers only what
        changes. A feature that is entirely new is a new part.
      </p>
      <div class="button-row">
        <Button type="submit" variant="primary" disabled={action.pending || text.trim() === ""}>
          Start round {round}
        </Button>
        <Button variant="quiet" onClick={() => setOpen(false)}>
          Keep it as built
        </Button>
      </div>
      <Failure of={action} />
    </form>
  );
}
