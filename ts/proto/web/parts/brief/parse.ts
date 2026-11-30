// A brief as lodge writes it for a session: a title, some lines on how to read it, and sections
// of lines. A line is indented under the line it belongs to, and what lodge wrote ends at the
// line's first vertical bar.
export interface BriefLine {
  readonly depth: number;
  // What lodge wrote before the bar, or null for a line without one.
  readonly label: string | null;
  readonly text: string;
}
interface Section {
  readonly title: string;
  readonly lines: readonly BriefLine[];
}
interface Brief {
  readonly title: string | null;
  readonly intro: readonly string[];
  readonly sections: readonly Section[];
}

function lineOf(raw: string): BriefLine {
  const depth = Math.floor((raw.length - raw.trimStart().length) / 2);
  const text = raw.trim();
  if (text.startsWith("| ")) return { depth, label: null, text: text.slice(2) };
  const bar = text.indexOf(" | ");
  return bar === -1
    ? { depth, label: null, text }
    : { depth, label: text.slice(0, bar), text: text.slice(bar + 3) };
}

export function parseBrief(text: string): Brief {
  let title: string | null = null;
  const intro: string[] = [];
  const sections: { title: string; lines: BriefLine[] }[] = [];
  for (const raw of text.split("\n")) {
    if (raw.trim() === "") continue;
    const current = sections.at(-1);
    if (raw.startsWith("## ")) sections.push({ title: raw.slice(3), lines: [] });
    else if (raw.startsWith("# ")) title = raw.slice(2);
    else if (current) current.lines.push(lineOf(raw));
    else intro.push(raw);
  }
  return { title, intro, sections };
}
