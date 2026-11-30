import { Plus } from "lucide-preact";
import { useState } from "preact/hooks";
import { Button } from "../../parts/Button.tsx";

interface Props {
  readonly busy: boolean;
  readonly onAdd: (name: string, text: string, mock: boolean) => void;
}
// Adds a part to the end of the roadmap: its name, one line on what it is, and whether it has a
// face.
export function AddPart({ busy, onAdd }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [mock, setMock] = useState(false);
  const close = () => {
    setOpen(false);
    setName("");
    setText("");
    setMock(false);
  };
  if (!open)
    return (
      <button type="button" class="btn btn-plain add-part" onClick={() => setOpen(true)}>
        <Plus size={15} aria-hidden="true" />
        Add a part
      </button>
    );
  return (
    <form
      class="part-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === "") return;
        onAdd(name, text, mock);
        close();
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
          Add the part
        </Button>
        <Button variant="quiet" onClick={close}>
          Discard
        </Button>
      </div>
    </form>
  );
}
