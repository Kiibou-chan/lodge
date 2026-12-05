// A text as far as `length` allows, with a mark where it was cut, so that a reader does not take
// the cut for the end of it.
export const cut = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length)} (cut here: the text is longer)` : text;
