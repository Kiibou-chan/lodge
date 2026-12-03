import { useRef } from "preact/hooks";
import { useGrow } from "./useGrow.ts";

interface Props {
  readonly value: string;
  readonly onInput: (value: string) => void;
  readonly placeholder?: string;
  readonly label: string;
}
// A text field of one line that wraps and grows with what is written, so a long answer is read
// whole. Enter sends the form it is in, and Shift with Enter starts a new line.
export function GrowingField({ value, onInput, placeholder, label }: Props) {
  const field = useRef<HTMLTextAreaElement>(null);
  useGrow(field, value);
  return (
    <textarea
      ref={field}
      class="growing-field"
      rows={1}
      value={value}
      placeholder={placeholder}
      aria-label={label}
      onInput={(event) => onInput(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
