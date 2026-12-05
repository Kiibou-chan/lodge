import { marked, type Token, type Tokens } from "marked";

const BLOCKS = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "list",
  "list_item",
  "code",
  "table",
  "space",
  "hr",
  "html",
]);

// The words of a Markdown text without its mark-up: a link keeps its label, code its text, and
// blocks are kept apart by a space while inline pieces join as written.
function wordsOf(tokens: readonly Token[]): string {
  return tokens
    .map((token): string => {
      const words = tokenWords(token);
      return BLOCKS.has(token.type) ? ` ${words} ` : words;
    })
    .join("")
    .replace(/\s+/gu, " ")
    .trim();
}
function tokenWords(token: Token): string {
  switch (token.type) {
    case "space":
    case "hr":
    case "html":
    case "br":
      return " ";
    case "list":
      return (token as Tokens.List).items.map((item) => wordsOf(item.tokens)).join(" ");
    case "table": {
      const table = token as Tokens.Table;
      return [table.header, ...table.rows]
        .flatMap((row) => row.map((cell) => wordsOf(cell.tokens)))
        .join(" ");
    }
    default: {
      const inner = (token as { tokens?: Token[] }).tokens;
      return inner ? wordsOf(inner) : unescaped((token as { text?: string }).text ?? "");
    }
  }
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
