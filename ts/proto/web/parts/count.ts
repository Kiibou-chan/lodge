// A count with its noun in the right number: "1 record", "2 records".
export const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
