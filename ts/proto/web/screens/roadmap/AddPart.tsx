import { Plus } from "lucide-preact";
import { useState } from "preact/hooks";
import { type PartFields, PartForm } from "./PartForm.tsx";

interface Props {
  readonly busy: boolean;
  readonly onAdd: (fields: PartFields) => void;
}
// Adds a part to the end of the roadmap.
export function AddPart({ busy, onAdd }: Props) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" class="btn btn-plain add-part" onClick={() => setOpen(true)}>
        <Plus size={15} aria-hidden="true" />
        Add a part
      </button>
    );
  return (
    <PartForm submit="Add the part" busy={busy} onSubmit={onAdd} onClose={() => setOpen(false)} />
  );
}
