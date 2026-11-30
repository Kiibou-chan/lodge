import type { ThreadItem } from "../../../api/types.ts";
import { reply } from "../../../api/waiting.ts";
import { TextForm } from "../../../parts/TextForm.tsx";
import { useAction } from "../../../parts/useAction.ts";
import { person } from "../../../state/person.ts";
import { answered } from "../../../state/waiting.ts";
import { ActionError } from "./ActionError.tsx";
import { ChoiceForm, type Option } from "./ChoiceForm.tsx";

// The options of a question: with what each means when the asker gave that, bare otherwise.
function optionsOf(item: ThreadItem): readonly Option[] {
  if (item.choice) return item.choice.options;
  return item.options.map((label) => ({ label, text: null }));
}

export function ThreadAnswer({ item }: { readonly item: ThreadItem }) {
  const action = useAction();
  const send = (text: string) => answered(reply(item, person.value ?? "", text));
  const options = optionsOf(item);
  return (
    <div class="answer">
      {options.length > 0 ? (
        <ChoiceForm
          options={options}
          recommended={
            item.choice ? { at: item.choice.recommended, reason: item.choice.reason } : null
          }
          action={action}
          onAnswer={send}
        />
      ) : (
        <TextForm
          label="Your reply"
          submit="Reply"
          primary
          action={action}
          onSubmit={send}
          rows={3}
        />
      )}
      <ActionError action={action} />
    </div>
  );
}
