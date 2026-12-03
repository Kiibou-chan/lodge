// Text and lines for drawings in SVG, which wraps no text itself.

// Splits a text into at most `lines` lines of about `chars` characters, at spaces; the last line
// ends with an ellipsis where the text goes on.
export function wrapped(text: string, chars: number, lines: number): readonly string[] {
  const words = text.split(/\s+/u).filter(Boolean);
  const out: string[] = [];
  let now = "";
  for (const word of words) {
    const next = now === "" ? word : `${now} ${word}`;
    if (next.length <= chars || now === "") now = next;
    else {
      out.push(now);
      now = word;
    }
  }
  if (now !== "") out.push(now);
  if (out.length <= lines) return out.map((line) => clipped(line, chars));
  const kept = out.slice(0, lines);
  const last = kept.length - 1;
  kept[last] = `${clipped(kept[last] ?? "", chars - 1).replace(/[\s,.;:]+$/u, "")}…`;
  return kept;
}
const clipped = (line: string, chars: number) =>
  line.length <= chars ? line : `${line.slice(0, Math.max(1, chars - 1))}…`;

// About how many characters of the drawings' type fit in a width.
export const charsIn = (width: number) => Math.max(6, Math.floor(width / 6.6));

// A curve from one point to another that leaves and arrives level.
export function across(x1: number, y1: number, x2: number, y2: number): string {
  const mid = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
}
// A curve between two points above each other that bows out to the left by `bow`.
export function bowed(x: number, y1: number, y2: number, bow: number): string {
  return `M ${x} ${y1} C ${x - bow} ${y1}, ${x - bow} ${y2}, ${x} ${y2}`;
}
