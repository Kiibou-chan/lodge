import { useState } from "preact/hooks";
import { Button } from "../../parts/Button.tsx";

export interface PartFields {
  readonly name: string;
  readonly text: string;
  readonly mock: boolean;
}
interface Props {
  // What the form starts with; nothing for a new part.
  readonly initial?: PartFields;
  // What the button that sends the form says.
  readonly submit: string;
  readonly busy: boolean;
  readonly onSubmit: (fields: PartFields) => void;
  readonly onClose: () => void;
}
// The fields of a part: its name, one line on what it is, and whether it has a face.
export function PartForm({ initial, submit, busy, onSubmit, onClose }: Props) {
  const [name, setName] = useState(initial?.name ?? "");
  const [text, setText] = useState(initial?.text ?? "");
  const [mock, setMock] = useState(initial?.mock ?? false);
  return (
    <form
      class="part-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === "") return;
        onSubmit({ name, text, mock });
        onClose();
      }}
    >
      <label>
        <span class="label">Name</span>
        {/* biome-ignore lint/a11y/noAutofocus: the form opens on the person's own click. */}
        <input autoFocus value={name} onInput={(event) => setName(event.currentTarget.value)} />
      </label>
      <label>
        <span class="label">What it is, in one line</span>
        <input value={text} onInput={(event) => setText(event.currentTarget.value)} />
      </label>
      <label class="check">
        <input
          type="checkbox"
          checked={mock}
          onChange={(event) => setMock(event.currentTarget.checked)}
        />
        It has a screen, so its plan needs a mock
      </label>
      <div class="button-row">
        <Button type="submit" variant="primary" disabled={busy || name.trim() === ""}>
          {submit}
        </Button>
        <Button variant="quiet" onClick={onClose}>
          Discard
        </Button>
      </div>
    </form>
  );
}
