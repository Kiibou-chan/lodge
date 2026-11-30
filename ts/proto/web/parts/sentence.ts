// The text with its first letter capitalised, for words that are kept lowercase as data.
export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
