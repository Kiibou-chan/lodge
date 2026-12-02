// A count with its noun in the right number: "1 record", "2 records".
export const count = (n: number, noun: string, many = `${noun}s`) =>
  `${n} ${n === 1 ? noun : many}`;

const LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });
// A list in a sentence, with the comma before its "and": "a, b, and c".
export const listed = (items: readonly string[]) =>
  items.length > 2 ? LIST.format(items).replace(/ and (?!.* and )/u, ", and ") : LIST.format(items);
