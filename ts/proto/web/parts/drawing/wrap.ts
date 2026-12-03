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

// A path through the points of an edge: a curve that leaves and arrives level between two, a
// curve with the middle two as its handles for four, and straight pieces otherwise.
export function curveThrough(points: readonly { x: number; y: number }[]): string {
  const [a, b, c, d] = points;
  if (!a || !b) return "";
  if (points.length === 2) {
    const mid = (a.x + b.x) / 2;
    return `M ${a.x} ${a.y} C ${mid} ${a.y}, ${mid} ${b.y}, ${b.x} ${b.y}`;
  }
  if (points.length === 4 && c && d)
    return `M ${a.x} ${a.y} C ${b.x} ${b.y}, ${c.x} ${c.y}, ${d.x} ${d.y}`;
  return points.map((point, at) => `${at === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
}
