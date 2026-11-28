import { casefold, hasHidden, strip } from "./text.ts";
import type { Severity } from "./workflow.ts";

const MAX_LINE = 10_000;
export const SEVERITY_NAMES: Readonly<Record<Severity, string>> = {
  blocking: "Blocking",
  important: "Important",
  minor: "Minor",
};
// Line breaks splitLines honours that a page shows as nothing or as a space.
const UNSHOWN_BREAKS: ReadonlySet<number> = new Set([11, 12, 28, 29, 30, 133, 8232, 8233]);
// Letters a page draws like a Latin letter, after NFKC and case folding.
const CONFUSABLES: Readonly<Record<string, string>> = {
  а: "a",
  в: "b",
  е: "e",
  ё: "e",
  і: "i",
  ї: "i",
  ј: "j",
  к: "k",
  м: "m",
  н: "h",
  о: "o",
  р: "p",
  с: "c",
  т: "t",
  у: "y",
  х: "x",
  ѕ: "s",
  ԁ: "d",
  ԛ: "q",
  ԝ: "w",
  ӏ: "l",
  ɡ: "g",
  α: "a",
  β: "b",
  ε: "e",
  η: "h",
  ι: "i",
  κ: "k",
  μ: "m",
  ν: "n",
  ο: "o",
  ρ: "p",
  τ: "t",
  υ: "y",
  χ: "x",
  ζ: "z",
  ı: "i",
  ɪ: "i",
  ʙ: "b",
  ᴄ: "c",
  ᴅ: "d",
  ᴇ: "e",
  ɢ: "g",
  ʜ: "h",
  ᴊ: "j",
  ᴋ: "k",
  ʟ: "l",
  ᴍ: "m",
  ɴ: "n",
  ᴏ: "o",
  ᴘ: "p",
  ʀ: "r",
  ꜱ: "s",
  ᴛ: "t",
  ᴜ: "u",
  ᴠ: "v",
  ᴡ: "w",
  ʏ: "y",
  ᴢ: "z",
};
const NAMED_REFERENCES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  shy: "",
  zwj: "",
  zwnj: "",
};
const REFERENCE = /&(?:#([0-9]{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{0,31}));/gu;
const LOOKS_LIKE =
  /(?<![\p{L}\p{N}])(?:block|critical|major|important|minor|nit|sever|finding|issue)/u;
const EMPHASIS = /[*_`~\\]/gu;
const HTML_HEADING = /<h[1-6](?:[ \t>/]|$)/iu;

export interface Heading {
  readonly indent: number;
  readonly level: number;
  readonly title: string;
}
export interface Fence {
  readonly indent: number;
  readonly mark: string;
  readonly info: string;
}
function leadingSpaces(line: string): number {
  let i = 0;
  while (i < line.length && line[i] === " ") i++;
  return i;
}
function isBlank(ch: string | undefined): boolean {
  return ch === " " || ch === "\t";
}
// An ATX heading as CommonMark reads one: up to three spaces, one to six #, then a space or the end.
export function headingOf(line: string): Heading | null {
  const indent = leadingSpaces(line);
  if (indent > 3) return null;
  let after = indent;
  while (after < line.length && line[after] === "#") after++;
  const level = after - indent;
  if (level < 1 || level > 6 || (after < line.length && !isBlank(line[after]))) return null;
  let end = line.length;
  while (end > after && isBlank(line[end - 1])) end--;
  let closing = end;
  while (closing > after && line[closing - 1] === "#") closing--;
  if (closing === after || isBlank(line[closing - 1])) end = closing;
  return { indent, level, title: strip(line.slice(after, end)) };
}
// A line opening or closing a code fence: three or more backticks or tildes, then the info string.
export function fenceOf(line: string): Fence | null {
  let i = 0;
  while (i < line.length && isBlank(line[i])) i++;
  const char = line[i];
  if (char !== "`" && char !== "~") return null;
  let end = i;
  while (line[end] === char) end++;
  if (end - i < 3) return null;
  const indent = line.slice(0, i).includes("\t") ? 4 : i;
  return { indent, mark: line.slice(i, end), info: line.slice(end) };
}
// A heading a page may read inside a list item or as code: indented four or more, or by a tab.
export function isIndentedHeading(line: string): boolean {
  let i = 0;
  while (i < line.length && isBlank(line[i])) i++;
  return i > 0 && headingOf(line) === null && headingOf(line.slice(i)) !== null;
}
// The first character of a line that a page does not show, as a problem; null when there is none.
export function unshownProblem(line: string): string | null {
  if (line.length > MAX_LINE) return `a line longer than ${MAX_LINE} characters`;
  for (const ch of line) {
    const cp = ch.codePointAt(0) as number;
    if (UNSHOWN_BREAKS.has(cp))
      return "a line break other than a newline, which a page does not show";
    if (cp >= 0xd800 && cp <= 0xdfff) return "bytes that are not UTF-8";
    if (cp !== 9 && hasHidden(ch))
      return `a character a page does not show, U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
  }
  return null;
}
function decodedReferences(text: string): string {
  return text.replace(REFERENCE, (_, dec: string, hex: string, name: string) => {
    if (name !== undefined) return NAMED_REFERENCES[name.toLowerCase()] ?? "";
    const cp = dec !== undefined ? Number.parseInt(dec, 10) : Number.parseInt(hex, 16);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
  });
}
// The Latin letters a reader takes a text to spell.
function lettersOf(text: string): string {
  let letters = "";
  for (const ch of casefold(decodedReferences(text).normalize("NFKC"))) {
    const latin = CONFUSABLES[ch] ?? ch;
    if (latin >= "a" && latin <= "z") letters += latin;
  }
  return letters;
}
export function severitySpelled(text: string): Severity | null {
  const letters = lettersOf(text);
  return letters === "blocking" || letters === "important" || letters === "minor" ? letters : null;
}
export function looksLikeSeverity(title: string): boolean {
  const folded = casefold(title);
  return LOOKS_LIKE.test(folded) || LOOKS_LIKE.test(folded.replace(EMPHASIS, ""));
}
export function isPlainAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x20 || c > 0x7e || c === 0x26) return false;
  }
  return true;
}
export function hasHtmlHeading(line: string): boolean {
  return HTML_HEADING.test(line);
}
// The severity a table row's cell reads as, when the line is a row.
export function severityCell(line: string): Severity | null {
  if (!line.includes("|")) return null;
  for (const cell of line.split("|")) {
    const severity = severitySpelled(cell);
    if (severity) return severity;
  }
  return null;
}
export function isBlankLine(line: string): boolean {
  return strip(line) === "";
}
