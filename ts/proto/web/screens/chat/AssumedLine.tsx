import type { ComponentChildren } from "preact";
import { askInstead } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  readonly project: string;
  readonly record: string;
  // Whether she can still take the record back: it stands, she has not confirmed it, and no turn
  // runs.
  readonly open: boolean;
  readonly onChanged: () => void;
  // The record's line.
  readonly children: ComponentChildren;
}
// A record the session concluded itself, with the one click that takes it back and has the
// session ask it as an open point.
export function AssumedLine({ project, record, open, onChanged, children }: Props) {
  const action = useAction("The record was not taken back");
  return (
    <div class="assumed-line">
      {children}
      {open && (
        <Button
          disabled={action.pending}
          onClick={() =>
            void action.run(async () => {
              await askInstead(project, record);
              onChanged();
            })
          }
        >
          Ask me instead
        </Button>
      )}
      <Failure of={action} />
    </div>
  );
}
