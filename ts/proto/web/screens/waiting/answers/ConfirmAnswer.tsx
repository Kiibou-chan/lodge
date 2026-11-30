import type { ConfirmItem } from "../../../api/types.ts";
import { confirmDecision } from "../../../api/waiting.ts";
import { TextForm } from "../../../parts/TextForm.tsx";
import { useAction } from "../../../parts/useAction.ts";
import { answered } from "../../../state/waiting.ts";
import { ActionError } from "./ActionError.tsx";

export function ConfirmAnswer({ item }: { readonly item: ConfirmItem }) {
  const action = useAction();
  return (
    <div class="answer">
      <p class="hint">Confirming makes this decision read as yours; your words are kept with it.</p>
      <TextForm
        label="Your words"
        submit="Confirm"
        primary
        action={action}
        onSubmit={(words) => answered(confirmDecision(item, words))}
      />
      <ActionError action={action} />
    </div>
  );
}
