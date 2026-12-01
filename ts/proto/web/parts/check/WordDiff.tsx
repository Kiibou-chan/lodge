import { diffWords } from "diff";
import type { ComponentChildren } from "preact";

// Below this share of unchanged text a redraft is a rewrite, and marking its words helps nobody.
const REWRITE_BELOW = 0.6;

interface Props {
  readonly before: string;
  readonly after: string;
  // Shown in place of the later draft alone where it is a rewrite.
  readonly rewritten?: ComponentChildren;
}
// A draft beside the one before it: the words that left struck through and the words that came in
// marked, or the draft as it is when little of the earlier one remains.
export function WordDiff({ before, after, rewritten }: Props) {
  const parts = diffWords(before, after);
  const same = parts
    .filter((part) => !part.added && !part.removed)
    .reduce((sum, part) => sum + part.value.length, 0);
  if (same < REWRITE_BELOW * Math.max(before.length, after.length))
    return rewritten ?? <p class="draft-text">{after}</p>;
  return (
    <p class="draft-text">
      {parts.map((part, index) => {
        // Parts have no identity beyond their place in the diff.
        const key = `${index}${part.value}`;
        if (part.removed) return <del key={key}>{part.value}</del>;
        if (part.added) return <ins key={key}>{part.value}</ins>;
        return <span key={key}>{part.value}</span>;
      })}
    </p>
  );
}
