import { useState } from "preact/hooks";
import { Button } from "./Button.tsx";
import type { Action } from "./useAction.ts";

interface Props {
  readonly label: string;
  readonly submit: string;
  readonly action: Action;
  readonly onSubmit: (text: string) => Promise<unknown>;
  readonly placeholder?: string;
  readonly primary?: boolean;
  readonly rows?: number;
  // The text the field starts with.
  readonly initial?: string;
}
// One labelled text field and its button; Ctrl+Enter sends.
export function TextForm({
  label,
  submit,
  action,
  onSubmit,
  placeholder,
  primary,
  rows = 2,
  initial = "",
}: Props) {
  const [text, setText] = useState(initial);
  const send = () => {
    if (text.trim() !== "") void action.run(() => onSubmit(text.trim()));
  };
  return (
    <form
      class="text-form"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <label>
        <span class="label">{label}</span>
        <textarea
          rows={rows}
          value={text}
          placeholder={placeholder}
          onInput={(event) => setText(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) send();
          }}
        />
      </label>
      <Button
        type="submit"
        variant={primary ? "primary" : "plain"}
        disabled={action.pending || text.trim() === ""}
      >
        {submit}
      </Button>
    </form>
  );
}
