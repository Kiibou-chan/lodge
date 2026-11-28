const ESC = "\u001b";
const BEL = "\u0007";
// A terminal turns \r\n into \r\r\n.
const RETURNS = /\r+$/u;

export const LINE_LIMIT = 8 * 1024 * 1024;
export class LineTooLong extends Error {
  constructor(readonly limit: number) {
    super(`a line over ${limit} characters`);
    this.name = "LineTooLong";
  }
}
// Linear in the input: only the new chunk is searched, the pending line kept in parts.
export function splitLines(limit = LINE_LIMIT): (chunk: string) => readonly string[] {
  let parts: string[] = [];
  let pending = 0;
  return (chunk) => {
    const lines: string[] = [];
    let from = 0;
    for (let at = chunk.indexOf("\n"); at >= 0; at = chunk.indexOf("\n", from)) {
      if (pending + at - from > limit) throw new LineTooLong(limit);
      parts.push(chunk.slice(from, at));
      lines.push(parts.join("").replace(RETURNS, ""));
      parts = [];
      pending = 0;
      from = at + 1;
    }
    pending += chunk.length - from;
    if (pending > limit) throw new LineTooLong(limit);
    if (from < chunk.length) parts.push(chunk.slice(from));
    return lines;
  };
}
// The index after the CSI sequence whose parameters start at `at`: its final byte is 0x40 to 0x7e.
function afterCsi(line: string, at: number): number {
  let i = at;
  while (i < line.length && !(line.charCodeAt(i) >= 0x40 && line.charCodeAt(i) <= 0x7e)) i += 1;
  return i + 1;
}
// The index after the OSC sequence whose text starts at `at`: it ends with BEL or ESC \.
function afterOsc(line: string, at: number): number {
  for (let i = at; i < line.length; i += 1) {
    if (line[i] === BEL) return i + 1;
    if (line[i] === ESC && line[i + 1] === "\\") return i + 2;
  }
  return line.length;
}
// A column move (CSI n G) or a cursor forward (CSI n C) between words lays them out as a space.
const MOVES = new Set(["G", "C"]);
// The line without escape sequences, each cursor move along the line one space.
export function plain(line: string): string {
  let text = "";
  let i = 0;
  while (i < line.length) {
    const next = line[i + 1];
    if (line[i] === ESC && next === "[") {
      i = afterCsi(line, i + 2);
      if (MOVES.has(line[i - 1] ?? "")) text += " ";
    } else if (line[i] === ESC && next === "]") i = afterOsc(line, i + 2);
    else {
      text += line[i];
      i += 1;
    }
  }
  return text;
}
