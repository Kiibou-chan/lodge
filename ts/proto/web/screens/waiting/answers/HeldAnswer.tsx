import type { Held, HeldItem } from "../../../api/types.ts";
import { approve, decline } from "../../../api/waiting.ts";
import { Button } from "../../../parts/Button.tsx";
import { Failure } from "../../../parts/Failure.tsx";
import { TextForm } from "../../../parts/TextForm.tsx";
import { useAction } from "../../../parts/useAction.ts";
import { answered } from "../../../state/waiting.ts";

interface Props {
  readonly item: HeldItem;
  readonly held: Held | undefined;
}
// A flagged item is in effect already: it is confirmed or reversed, not approved or declined.
export function HeldAnswer({ item, held }: Props) {
  const action = useAction("The answer was not recorded");
  const flagged = item.state === "flagged";
  const fixed = flagged && held?.kind === "act" ? held.reversible : null;
  return (
    <div class="answer">
      <Button
        variant="primary"
        disabled={action.pending}
        onClick={() => void action.run(() => answered(approve(item)))}
      >
        {flagged ? "Confirm" : "Approve"}
      </Button>
      {fixed ? (
        <p class="hint">No longer reversible: {fixed}</p>
      ) : (
        <TextForm
          label={flagged ? "Reason for reversing" : "Reason for declining"}
          submit={flagged ? "Reverse" : "Decline"}
          action={action}
          onSubmit={(reason) => answered(decline(item, reason))}
        />
      )}
      <Failure of={action} />
    </div>
  );
}
