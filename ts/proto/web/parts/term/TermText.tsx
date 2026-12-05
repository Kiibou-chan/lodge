import { signal } from "@preact/signals";
import { useId } from "preact/hooks";
import { marked } from "../../../shared/terms.ts";
import { type KnownTerm, useKnownTerms } from "./TermsContext.tsx";

// The word whose popover shows: one at a time, whether it was hovered or focused.
const shown = signal<string | null>(null);

// A word that is a term of the project: dotted underline, and its meaning in a popover on hover
// and on focus, closed with Escape. Not for use inside a link or a button: it takes the focus.
function TermWord({ term, children }: { readonly term: KnownTerm; readonly children: string }) {
  const id = useId();
  const show = () => {
    shown.value = id;
  };
  const hide = () => {
    if (shown.value === id) shown.value = null;
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a word that shows its meaning on hover and focus
    <abbr
      class="term-word"
      tabIndex={0}
      aria-describedby={id}
      data-shown={shown.value === id ? "" : undefined}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(event) => {
        if (event.key === "Escape") hide();
      }}
    >
      {children}
      <span class="term-pop" role="tooltip" id={id}>
        <span class="term-pop-box">
          <strong>{term.word}</strong>
          {term.means}
        </span>
      </span>
    </abbr>
  );
}

// A word that is a term, inside a link: the dotted underline and the meaning in a `title`.
function TermMark({ term, children }: { readonly term: KnownTerm; readonly children: string }) {
  return (
    <span class="term-word term-plain" title={`${term.word}: ${term.means}`}>
      {children}
    </span>
  );
}

interface Props {
  readonly text: string;
  // Set where the text is inside a link or a button.
  readonly plain?: boolean;
}
// A text with the first use of each term of the project marked in it.
export function TermText({ text, plain }: Props) {
  const terms = useKnownTerms();
  if (terms.length === 0) return <>{text}</>;
  const byId = new Map(terms.map((term) => [term.id, term]));
  const Word = plain ? TermMark : TermWord;
  return (
    <>
      {marked(text, terms).map((part, at) => {
        const term = part.term === undefined ? undefined : byId.get(part.term);
        return term ? (
          <Word key={`${at}-${part.text}`} term={term}>
            {part.text}
          </Word>
        ) : (
          part.text
        );
      })}
    </>
  );
}
