import type { GoItem } from "../../../api/types.ts";
import { go, sendBack } from "../../../api/waiting.ts";
import { Button } from "../../../parts/Button.tsx";
import { TextForm } from "../../../parts/TextForm.tsx";
import { useAction } from "../../../parts/useAction.ts";
import { answered } from "../../../state/waiting.ts";
import { ActionError } from "./ActionError.tsx";

export function GoAnswer({ item }: { readonly item: GoItem }) {
  const action = useAction();
  const has = (operation: string) => item.answers.some((a) => a.operation === operation);
  return (
    <div class="answer">
      {has("go") && (
        <Button
          variant="primary"
          disabled={action.pending}
          onClick={() => void action.run(() => answered(go(item)))}
        >
          Go
        </Button>
      )}
      {has("back") && (
        <TextForm
          label="Reason for sending back"
          submit="Send back"
          action={action}
          onSubmit={(reason) => answered(sendBack(item, reason))}
        />
      )}
      <ActionError action={action} />
    </div>
  );
}
