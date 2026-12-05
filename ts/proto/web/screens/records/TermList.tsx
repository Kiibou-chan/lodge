import { Link } from "wouter-preact";
import type { Term } from "../../../shared/terms.ts";
import { recordPath } from "../../parts/RecordLink.tsx";

interface Props {
  readonly project: string;
  readonly terms: readonly Term[];
  // The term whose page is open.
  readonly open: string | null;
}
// The words of a project that mean something particular in it, each with its meaning; a row opens
// the term's page.
export function TermList({ project, terms, open }: Props) {
  if (terms.length === 0)
    return (
      <p class="empty">
        No terms yet. A term is a word that means something particular in this project. The session
        adds one when the chat agrees what a word means.
      </p>
    );
  return (
    <section class="group-list">
      <ol class="rows">
        {terms.map((term) => (
          <li key={term.id}>
            <Link
              href={recordPath(project, term.id)}
              class={`row${term.id === open ? " active" : ""}`}
              aria-current={term.id === open ? "true" : undefined}
            >
              <span class="row-line">{term.word}</span>
              <span class="row-meta">{term.means}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
