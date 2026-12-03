import type { Sectioned } from "../../api/sections.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import type { Action } from "../../parts/useAction.ts";
import { LARGE } from "./sections.ts";

interface Props {
  // How many entries the area has.
  readonly entries: number;
  readonly sectioned: Sectioned | undefined;
  readonly action: Action;
  readonly onPropose: () => void;
  readonly onAccept: () => void;
  readonly onChange: () => void;
  readonly onDrop: () => void;
}
// What the person can do about an area's sections: ask for them once the area is long, answer a
// proposal, or change the ones she took.
export function SectionTools(props: Props) {
  const { entries, sectioned, action, onPropose, onAccept, onChange, onDrop } = props;
  if (!sectioned)
    return entries > LARGE ? (
      <div class="section-tools">
        <Button variant="quiet" disabled={action.pending} onClick={onPropose}>
          {action.pending ? "Sorting the entries…" : "Propose sections"}
        </Button>
        <Failure of={action} />
      </div>
    ) : null;
  if (sectioned.accepted)
    return (
      <div class="section-tools">
        <Button variant="quiet" onClick={onChange}>
          Change sections
        </Button>
        <Failure of={action} />
      </div>
    );
  return (
    <div class="section-proposal">
      <p>Proposed: {count(sectioned.sections.length, "section")}.</p>
      <p class="meta">Sections only order the page. No entry changes.</p>
      <div class="button-row">
        <Button variant="primary" disabled={action.pending} onClick={onAccept}>
          Accept sections
        </Button>
        <Button disabled={action.pending} onClick={onChange}>
          Change sections
        </Button>
        <Button variant="quiet" disabled={action.pending} onClick={onDrop}>
          Discard proposal
        </Button>
      </div>
      <Failure of={action} />
    </div>
  );
}
