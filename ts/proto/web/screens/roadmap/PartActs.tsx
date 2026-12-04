import { ArrowDown, ArrowUp } from "lucide-preact";
import { useState } from "preact/hooks";
import type { PartStanding } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import type { Part } from "../chat/parts.ts";

interface Props {
  readonly part: Part;
  readonly busy: boolean;
  // Absent for the first and the last row, and for a part that is not on the list.
  readonly up?: (() => void) | undefined;
  readonly down?: (() => void) | undefined;
  // Absent while the part is being edited.
  readonly onEdit: (() => void) | undefined;
  readonly onSet: (state: PartStanding) => void;
}

// What the person can do to a part as a whole: move it, edit it, set it aside, or drop it. Dropping
// asks once more.
export function PartActs({ part, busy, up, down, onEdit, onSet }: Props) {
  const [dropping, setDropping] = useState(false);
  const listed = part.state === "on" || part.state === "proposed";
  if (dropping)
    return (
      <div class="button-row part-acts" data-tone="flag">
        <span>Drop “{part.name}”? It moves to “Dropped”, and you can put it back from there.</span>
        <Button disabled={busy} onClick={() => onSet("dropped")}>
          Drop it
        </Button>
        <Button variant="quiet" onClick={() => setDropping(false)}>
          Keep it
        </Button>
      </div>
    );
  return (
    <div class="button-row part-acts">
      {up && (
        <button type="button" class="icon-btn" aria-label="Move up" title="Move up" onClick={up}>
          <ArrowUp size={15} aria-hidden="true" />
        </button>
      )}
      {down && (
        <button
          type="button"
          class="icon-btn"
          aria-label="Move down"
          title="Move down"
          onClick={down}
        >
          <ArrowDown size={15} aria-hidden="true" />
        </button>
      )}
      {onEdit && (
        <Button variant="quiet" disabled={busy} onClick={onEdit}>
          Edit this part
        </Button>
      )}
      {!listed && (
        <Button disabled={busy} onClick={() => onSet("on")}>
          Put back on the list
        </Button>
      )}
      {part.state !== "later" && (
        <Button variant="quiet" disabled={busy} onClick={() => onSet("later")}>
          Move to later
        </Button>
      )}
      {part.state !== "dropped" && (
        <span class="part-drop">
          <Button variant="quiet" disabled={busy} onClick={() => setDropping(true)}>
            Drop this part
          </Button>
        </span>
      )}
    </div>
  );
}
