import { marked, type Token, type Tokens } from "marked";

// The words of a Markdown text without its mark-up: a link keeps its label, code its text.
function wordsOf(tokens: readonly Token[]): string {
  return tokens
    .map((token): string => {
      switch (token.type) {
        case "space":
        case "hr":
        case "html":
          return " ";
        case "br":
          return " ";
        case "list":
          return (token as Tokens.List).items.map((item) => wordsOf(item.tokens)).join(" ");
        default: {
          const inner = (token as { tokens?: Token[] }).tokens;
          return inner ? wordsOf(inner) : unescaped((token as { text?: string }).text ?? "");
        }
      }
    })
    .join(" ")
    .replace(/\s+/gu, " ")
    .trim();
}
const unescaped = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|#39);/gu, (_all, name: string) => PLAIN[name] ?? "");
const PLAIN: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
};

// What an exchange is about when nothing named it: the first sentence of the framing message as
// plain text.
export function firstSentence(text: string): string {
  const plain = wordsOf(marked.lexer(text));
  return /^.*?[.?!](?=\s|$)/u.exec(plain)?.[0] ?? plain;
}
