import type { ThreadItem } from "../../../api/types.ts";
import { reply } from "../../../api/waiting.ts";
import { Button } from "../../../parts/Button.tsx";
import { TextForm } from "../../../parts/TextForm.tsx";
import { useAction } from "../../../parts/useAction.ts";
import { person } from "../../../state/person.ts";
import { answered } from "../../../state/waiting.ts";
import { ActionError } from "./ActionError.tsx";

export function ThreadAnswer({ item }: { readonly item: ThreadItem }) {
  const action = useAction();
  const send = (text: string) => answered(reply(item, person.value ?? "", text));
  return (
    <div class="answer">
      {item.options.length > 0 && (
        <ol class="options">
          {item.options.map((option) => (
            <li key={option}>
              <Button disabled={action.pending} onClick={() => void action.run(() => send(option))}>
                {option}
              </Button>
            </li>
          ))}
        </ol>
      )}
      <TextForm
        label={item.options.length > 0 ? "Or in your words" : "Your reply"}
        submit="Reply"
        primary={item.options.length === 0}
        action={action}
        onSubmit={send}
        rows={3}
      />
      <ActionError action={action} />
    </div>
  );
}
