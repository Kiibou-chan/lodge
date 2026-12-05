// The project's terms as a session reads them: each with its ID, word, meaning, where it comes
// from, who settled it and when, and the records that use it.
import type { Listed } from "../../shared/planCalls.ts";
import { dayOf, termsOf } from "../../shared/terms.ts";

export interface TermRead {
  readonly id: string;
  readonly word: string;
  readonly means: string;
  readonly area: string | null;
  // The records and chat entries the meaning comes from.
  readonly from: readonly string[];
  readonly settledBy: "you" | "the session";
  // The day it was settled, as YYYY-MM-DD in the reader's own zone.
  readonly settledOn: string;
  // The records whose title or text has the word, by the ID of the entry that holds them.
  readonly usedBy: readonly string[];
}

export const termsRead = (events: readonly Listed[]): readonly TermRead[] =>
  termsOf(events).map((term) => ({
    id: term.id,
    word: term.word,
    means: term.means,
    area: term.area,
    from: term.from,
    settledBy: term.settled.by,
    settledOn: dayOf(term.settled.at),
    usedBy: term.uses,
  }));
