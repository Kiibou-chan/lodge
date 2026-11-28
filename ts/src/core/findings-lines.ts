import { hasHidden, isPySpace, strip } from "./text.ts";
import type { Severity } from "./workflow.ts";

const MAX_LINE = 10_000;
export const SEVERITY_NAMES: Readonly<Record<Severity, string>> = {
  blocking: "Blocking",
  important: "Important",
  minor: "Minor",
};
// Line breaks splitLines honours that a page shows as nothing or as a space.
const UNSHOWN_BREAKS: ReadonlySet<number> = new Set([11, 12, 28, 29, 30, 133, 8232, 8233]);
const HTML_HEADING = /<h[1-6](?:[ \t>/]|$)/iu;
const UNDERLINE = /^[ \t]*(?:=+|-+)[ \t]*$/u;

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
export interface ListItem {
  readonly indent: number;
  readonly content: number;
  readonly text: string;
}
function leadingSpaces(line: string): number {
  let i = 0;
  while (i < line.length && line[i] === " ") i++;
  return i;
}
function isBlank(ch: string | undefined): boolean {
  return ch === " " || ch === "\t";
}
function isAsciiDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= "0" && ch <= "9";
}
function isAsciiLetter(ch: string | undefined): boolean {
  return ch !== undefined && ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z"));
}
// Joiners and selectors an emoji is drawn with.
function isEmojiPart(cp: number): boolean {
  return (
    cp === 0x200d ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    (cp >= 0xe0020 && cp <= 0xe007f) ||
    (cp >= 0xe0100 && cp <= 0xe01ef)
  );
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
  let start = after;
  while (start < end && isBlank(line[start])) start++;
  while (end > start && isBlank(line[end - 1])) end--;
  return { indent, level, title: line.slice(start, end) };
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
export function isSpaceOnly(text: string): boolean {
  for (const ch of text) if (!isBlank(ch)) return false;
  return true;
}
// A list item's start: up to nine digits and . or ), or one of - * +, then a space or the end.
export function listItemOf(line: string): ListItem | null {
  if (isThematicBreak(line)) return null;
  const indent = leadingSpaces(line);
  let end = indent;
  if (line[end] === "-" || line[end] === "*" || line[end] === "+") end++;
  else {
    while (end - indent < 9 && isAsciiDigit(line[end])) end++;
    if (end === indent || (line[end] !== "." && line[end] !== ")")) return null;
    end++;
  }
  if (end < line.length && !isBlank(line[end])) return null;
  let at = end;
  let gap = 0;
  while (at < line.length && isBlank(line[at])) {
    gap += line[at] === "\t" ? 4 : 1;
    at++;
  }
  return { indent, content: end + (gap > 4 ? 1 : Math.max(1, gap)), text: line.slice(at) };
}
function isThematicBreak(line: string): boolean {
  let mark = "";
  let count = 0;
  for (const ch of line) {
    if (isBlank(ch)) continue;
    if ((ch !== "-" && ch !== "*" && ch !== "_") || (mark && ch !== mark)) return false;
    mark = ch;
    count++;
  }
  return count >= 3;
}
// Where a line's text starts after block quote marks, list markers, and indentation.
function containerEnd(line: string): number {
  let i = 0;
  for (;;) {
    const ch = line[i];
    if (isBlank(ch) || ch === ">") i++;
    else if ((ch === "-" || ch === "*" || ch === "+") && isBlank(line[i + 1])) i += 2;
    else {
      let j = i;
      while (j - i < 9 && isAsciiDigit(line[j])) j++;
      if (j > i && (line[j] === "." || line[j] === ")") && isBlank(line[j + 1])) i = j + 2;
      else return i;
    }
  }
}
const LINK_DEFINITION = /^\[[^\]]*\]:/u;
// What a page may read differently from lodge in a line outside a code fence.
export function blockProblem(line: string, previous: string): string | null {
  const at = containerEnd(line);
  const next = line[at + 1];
  if (line.includes("<!--")) return "an HTML comment, which a page does not show";
  if (line[at] === "<" && (next === "/" || next === "!" || next === "?" || isAsciiLetter(next)))
    return "a line starting with an HTML tag, which a page may read as HTML; start lines with text";
  if (LINK_DEFINITION.test(line.slice(at)))
    return "a link reference definition, which a page does not show and may read the lines after it into; write links inline";
  if (HTML_HEADING.test(line)) return "an HTML heading; write headings with #";
  let indent = 0;
  while (isBlank(line[indent])) indent++;
  if (indent > 0 && headingOf(line) === null && headingOf(line.slice(indent)) !== null)
    return "a heading indented four or more spaces, which a page may read inside a list item; start headings at the line's start";
  if (UNDERLINE.test(line) && !isSpaceOnly(previous) && !headingOf(previous))
    return "a heading underlined with = or -; write headings with #";
  return null;
}
// A space other than space or tab where a page takes only those as space.
export function spaceProblem(line: string): string | null {
  if (!isSpaceOnly(line) && strip(line) === "")
    return "a line blank but for a space other than space or tab, which a page reads as text";
  if (fenceOf(line) && [...line].some((ch) => isPySpace(ch) && !isBlank(ch)))
    return "a code fence holding a space other than space or tab, which a page does not read as part of the fence";
  return null;
}
// The first character of a line that a page does not show, as a problem; null when there is none.
export function unshownProblem(line: string): string | null {
  if (line.length > MAX_LINE) return `a line longer than ${MAX_LINE} characters`;
  for (const ch of line) {
    const cp = ch.codePointAt(0) as number;
    if (UNSHOWN_BREAKS.has(cp))
      return "a line break other than a newline, which a page does not show";
    if (cp >= 0xd800 && cp <= 0xdfff) return "bytes that are not UTF-8";
    if (cp !== 9 && !isEmojiPart(cp) && hasHidden(ch))
      return `a character a page does not show, U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
  }
  return null;
}
