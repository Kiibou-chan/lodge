import { useState } from "preact/hooks";
import type { TakeBackTarget } from "../../api/takeback.ts";
import { TakeBackDialog } from "./TakeBackDialog.tsx";

// One thing the menu takes back, with its name where the menu has more than one.
export interface Taken {
  readonly what: TakeBackTarget;
  readonly name: string;
}
interface Props {
  readonly project: string;
  // What the menu takes back; the first is what runs again.
  readonly things: readonly Taken[];
  // Told once something is taken back.
  readonly onChanged: () => void;
}

// A "More" menu with "Run again" and "Take back", each confirmed in the take-back dialogue.
export function MoreMenu({ project, things, onChanged }: Props) {
  const [open, setOpen] = useState<{ thing: Taken; again: boolean } | null>(null);
  const [first] = things;
  if (!first) return null;
  // Her look is not run: what she looked at waits for her look again.
  const runs = first.what.kind !== "look";
  const pick = (thing: Taken, again: boolean) => (event: Event) => {
    (event.currentTarget as HTMLElement).closest("details")?.removeAttribute("open");
    setOpen({ thing, again });
  };
  return (
    <>
      <details class="more-menu">
        <summary>More</summary>
        <ul>
          {runs && (
            <li>
              <button type="button" onClick={pick(first, true)}>
                {things.length > 1 ? `Run ${first.name} again` : "Run again"}
              </button>
            </li>
          )}
          {things.map((thing) => (
            <li key={JSON.stringify(thing.what)}>
              <button type="button" onClick={pick(thing, false)}>
                {things.length > 1 ? `Take back ${thing.name}` : "Take back"}
              </button>
            </li>
          ))}
        </ul>
      </details>
      {open && (
        <TakeBackDialog
          project={project}
          what={open.thing.what}
          again={open.again}
          onClose={() => setOpen(null)}
          onDone={onChanged}
        />
      )}
    </>
  );
}
