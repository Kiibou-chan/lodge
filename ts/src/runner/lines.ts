const ESC = "\u001b";
const BEL = "\u0007";
// A terminal turns \r\n into \r\r\n.
const RETURNS = /\r+$/u;

export function splitLines(): (chunk: string) => readonly string[] {
  let rest = "";
  return (chunk) => {
    const parts = (rest + chunk).split("\n");
    rest = parts.pop() ?? "";
    return parts.map((line) => line.replace(RETURNS, ""));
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
export function plain(line: string): string {
  let text = "";
  let i = 0;
  while (i < line.length) {
    const next = line[i + 1];
    if (line[i] === ESC && next === "[") i = afterCsi(line, i + 2);
    else if (line[i] === ESC && next === "]") i = afterOsc(line, i + 2);
    else {
      text += line[i];
      i += 1;
    }
  }
  return text;
}
