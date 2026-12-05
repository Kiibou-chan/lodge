import { isOpen } from "../../../shared/askedBook.ts";
import type { Asked } from "../../../shared/talk.ts";

// A question of a talk to the author, as far as its cards need it.
export type Question = Pick<
  Asked,
  "key" | "text" | "would" | "ways" | "assumed" | "reply" | "answered" | "withdrawn"
>;
export interface Deck<T extends Question> {
  // The unanswered questions, in the order they were asked.
  readonly open: readonly T[];
  readonly current: T | null;
  readonly count: number;
  // The position of the current one among the unanswered ones, as "1 of 3"; empty where none is.
  readonly label: string;
  readonly previous: T | null;
  readonly next: T | null;
}

// The card to show: the one at `focus` where it is still unanswered, otherwise the first
// unanswered one after it, and the first of all where none follows.
export function deckOf<T extends Question>(questions: readonly T[], focus: string | null): Deck<T> {
  const open = questions.filter((each) => isOpen(each));
  const at = questions.findIndex((each) => each.key === focus);
  const after = at === -1 ? undefined : questions.slice(at).find((each) => isOpen(each));
  const current = after ?? open[0] ?? null;
  const index = current === null ? -1 : open.indexOf(current);
  return {
    open,
    current,
    count: open.length,
    label: current === null ? "" : `${index + 1} of ${open.length}`,
    previous: open[index - 1] ?? null,
    next: open[index + 1] ?? null,
  };
}
