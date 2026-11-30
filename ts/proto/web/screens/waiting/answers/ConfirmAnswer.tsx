import type { ConfirmItem } from "../../../api/types.ts";
import { confirmDecision } from "../../../api/waiting.ts";
import { Failure } from "../../../parts/Failure.tsx";
import { TextForm } from "../../../parts/TextForm.tsx";
import { useAction } from "../../../parts/useAction.ts";
import { answered } from "../../../state/waiting.ts";

export function ConfirmAnswer({ item }: { readonly item: ConfirmItem }) {
  const action = useAction("The decision was not confirmed");
  return (
    <div class="answer">
      <p class="hint">Confirming records this decision as yours. Your words are kept with it.</p>
      <TextForm
        label="Your words"
        submit="Confirm"
        primary
        action={action}
        onSubmit={(words) => answered(confirmDecision(item, words))}
      />
      <Failure of={action} />
    </div>
  );
}
