import {
  isPlainHeading,
  looksLikeSeverity,
  severityCell,
  severitySpelled,
} from "./findings-letters.ts";
import {
  blockProblem,
  type Fence,
  fenceOf,
  type Heading,
  headingOf,
  isSpaceOnly,
  listItemOf,
  SEVERITY_NAMES,
  spaceProblem,
  unshownProblem,
} from "./findings-lines.ts";
import { casefold, oneLine, strip } from "./text.ts";
import type { Finding, Severity, WorkflowProblem } from "./workflow.ts";

// The bounds on a review: its bytes, the findings it lists, and the problems a refusal names.
export const REVIEW_LIMITS = { bytes: 256 * 1024, findings: 200, problems: 20 } as const;
const NONE = /^no findings\.?$/u;
const HEADING_MARKUP = /[<[\]\\`]/u;

// outside: no severity heading above; head: under one, before its first finding; none: under one
// that says No findings.; item: under one, after a finding.
type Place = "outside" | "head" | "none" | "item";
interface Section {
  readonly severity: Severity;
  readonly name: string;
  readonly line: number;
  byHeading: boolean | null;
  content: number;
  // ended: a line less indented than the last finding's text ended its list; lazy: such a line
  // came straight after text, so a page may take it as part of the finding.
  after: "ended" | "lazy" | null;
}
interface Reading {
  readonly findings: Finding[];
  readonly problems: WorkflowProblem[];
  place: Place;
  section: Section | null;
  sawSeverity: boolean;
  noneAt: number | null;
  fence: (Fence & { readonly line: number }) | null;
}
function problem(reading: Reading, line: number, message: string): void {
  reading.problems.push({ step: null, message: `line ${line}: ${message}` });
}
function severityOf(heading: Heading): Severity | null {
  const word = casefold(heading.title);
  return heading.indent === 0 && heading.level === 2 && word in SEVERITY_NAMES
    ? (word as Severity)
    : null;
}
function closeSection(r: Reading): void {
  const section = r.section;
  if (section && r.place === "head")
    problem(
      r,
      section.line,
      `## ${section.name} holds no finding and does not say No findings.; list its findings or write No findings. under it`,
    );
  r.section = null;
  r.place = "outside";
}
function addItem(r: Reading, n: number, text: string, byHeading: boolean, content: number): void {
  const section = r.section as Section;
  const clean = strip(oneLine(text));
  if (r.place === "none")
    problem(r, n, `a finding under ## ${section.name} after its No findings.`);
  else if (!clean) problem(r, n, "an empty finding");
  else r.findings.push({ severity: section.severity, text: clean });
  if (r.place !== "none") {
    section.byHeading ??= byHeading;
    section.content = content;
    section.after = null;
    r.place = "item";
  }
}
function readNone(r: Reading, n: number): void {
  if (r.place === "outside") r.noneAt ??= n;
  else if (r.place === "head") r.place = "none";
  else if (r.place === "item") problem(r, n, "the review says No findings. and lists findings");
}
function readHeading(r: Reading, n: number, heading: Heading): void {
  const severity = severityOf(heading);
  const name = r.section?.name;
  if (severity) {
    closeSection(r);
    r.section = {
      severity,
      name: SEVERITY_NAMES[severity],
      line: n,
      byHeading: null,
      content: 0,
      after: null,
    };
    r.place = "head";
    r.sawSeverity = true;
  } else if (heading.level === 3 && r.section) addItem(r, n, heading.title, true, 0);
  else if (looksLikeSeverity(heading.title))
    problem(
      r,
      n,
      `'${heading.title}' looks like a severity heading; the severities are exactly ## Blocking, ## Important, and ## Minor`,
    );
  else if (r.place === "head" || (r.place === "none" && heading.level > 2))
    problem(
      r,
      n,
      `a heading under ## ${name} before its first finding; only - lines, ### headings, or No findings. stand there`,
    );
  else if (heading.level <= 2) closeSection(r);
  else if (r.place === "item" && r.section) r.section.after = "ended";
}
function columnOf(line: string): number {
  let column = 0;
  for (const ch of line) {
    if (ch === " ") column++;
    else if (ch === "\t") column += 4 - (column % 4);
    else break;
  }
  return column;
}
function endsList(r: Reading, line: string, previous: string): void {
  const section = r.section;
  if (r.place !== "item" || !section || columnOf(line) >= section.content) return;
  if (isSpaceOnly(previous)) section.after = "ended";
  else section.after ??= "lazy";
}
function readText(r: Reading, n: number, line: string, previous: string): void {
  const section = r.section;
  const item = listItemOf(line);
  if (isSpaceOnly(line)) return;
  if (NONE.test(casefold(strip(line)))) readNone(r, n);
  else if (!section) return;
  else if (r.place === "head" && item && item.indent <= 3)
    addItem(r, n, item.text, false, item.content);
  else if (r.place === "head" || (r.place === "none" && !item))
    problem(
      r,
      n,
      `text under ## ${section.name} that is not a finding; a finding is a line starting - or a ### heading`,
    );
  else if (!item) endsList(r, line, previous);
  else if (r.place === "none" || (!section.byHeading && item.indent < section.content))
    addItem(r, n, item.text, false, item.content);
  else if (section.byHeading || item.indent > 3 || section.after === null) return;
  else if (section.after === "ended") addItem(r, n, item.text, false, item.content);
  else
    problem(
      r,
      n,
      "a list line after a line less indented than the finding's text, which a page may read as a new finding or as part of the last; put a blank line before that line or indent it",
    );
}
function indentOf(line: string): number {
  let i = 0;
  while (line[i] === " ") i++;
  return i;
}
// Whether the line belongs to a code fence: opening, inside, or closing it.
function readFence(r: Reading, n: number, line: string): boolean {
  const fence = fenceOf(line);
  const open = r.fence;
  if (open) {
    if (open.indent >= 2 && !isSpaceOnly(line) && indentOf(line) < open.indent)
      problem(
        r,
        n,
        "a line inside a code fence indented less than the fence; a page may end the fence there",
      );
    else if (fence?.mark.startsWith(open.mark) && isSpaceOnly(fence.info)) {
      if (fence.indent <= 3) r.fence = null;
      else
        problem(
          r,
          n,
          "a line that may close the code fence, indented four or more spaces; a page may end the fence there, so indent it at most three",
        );
    }
    return true;
  }
  if (!fence) return false;
  if (fence.indent > 3)
    problem(r, n, "a code fence indented four or more spaces; indent it at most three");
  else if (fence.mark.startsWith("`") && fence.info.includes("`"))
    problem(
      r,
      n,
      "a line of backticks with a backtick after them, which a page reads as inline code, not a code fence",
    );
  else {
    if (r.place === "head" || r.place === "none")
      problem(
        r,
        n,
        `a code fence under ## ${r.section?.name} before its first finding; only - lines, ### headings, or No findings. stand there`,
      );
    if (r.place === "item" && r.section && fence.indent < r.section.content)
      r.section.after = "ended";
    r.fence = { ...fence, line: n };
  }
  return true;
}
// What a page may read differently from lodge in a line outside a fence.
function lineProblem(r: Reading, line: string, previous: string): string | null {
  const block = blockProblem(line, previous);
  if (block) return block;
  const heading = headingOf(line);
  const exact = heading && severityOf(heading);
  const item = heading?.level === 3 && r.section !== null;
  if (heading && !heading.title && !item)
    return "an empty heading, which a page shows as an empty heading or a rule; give every heading a title";
  if (heading && HEADING_MARKUP.test(heading.title))
    return "a heading holding <, [, ], \\, or a backtick, which a page may show as other text; write headings in plain text";
  if (heading && !exact && !item && !isPlainHeading(heading.title))
    return "a heading holding & or a character other than plain ASCII and accented Latin letters; write headings in plain text";
  const spelled = exact ? null : severitySpelled(line);
  if (spelled)
    return `a line that reads as ${SEVERITY_NAMES[spelled]}, which only the heading ## ${SEVERITY_NAMES[spelled]} at the start of a line gives`;
  const cell = severityCell(line);
  if (cell)
    return `a table cell that reads as ${SEVERITY_NAMES[cell]}; findings go under ## ${SEVERITY_NAMES[cell]} as - lines`;
  return null;
}
function readLine(r: Reading, n: number, line: string, previous: string): void {
  const space = spaceProblem(line);
  if (space) {
    problem(r, n, space);
    return;
  }
  if (readFence(r, n, line)) return;
  const found = lineProblem(r, line, previous);
  const heading = headingOf(line);
  if (found) problem(r, n, found);
  else if (heading) readHeading(r, n, heading);
  else readText(r, n, line, previous);
}
function finish(r: Reading): readonly Finding[] | readonly WorkflowProblem[] {
  if (r.fence) problem(r, r.fence.line, "a code fence that is never closed");
  closeSection(r);
  if (r.noneAt !== null && r.sawSeverity)
    problem(
      r,
      r.noneAt,
      "No findings. outside ## Blocking, ## Important, and ## Minor in a review that has them; write it under each of them that has none",
    );
  if (r.problems.length > 0) return r.problems;
  if (!r.sawSeverity && r.noneAt === null)
    return [{ step: null, message: "the review lists no findings and does not say No findings." }];
  if (r.findings.length > REVIEW_LIMITS.findings)
    return [
      {
        step: null,
        message: `the review lists ${r.findings.length} findings; a review lists at most ${REVIEW_LIMITS.findings}`,
      },
    ];
  return r.findings;
}
// The findings a review lists under ## Blocking, ## Important, and ## Minor, or the reasons it is
// refused; each of those headings holds findings or says No findings., and a review without them
// says No findings.
export function parseFindings(text: string): readonly Finding[] | readonly WorkflowProblem[] {
  const r: Reading = {
    findings: [],
    problems: [],
    place: "outside",
    section: null,
    sawSeverity: false,
    noneAt: null,
    fence: null,
  };
  const lines = (text.startsWith("﻿") ? text.slice(1) : text).split(/\r\n?|\n/u);
  for (const [i, line] of lines.entries()) {
    const unshown = unshownProblem(line);
    if (unshown) problem(r, i + 1, unshown);
  }
  if (r.problems.length > 0) return r.problems;
  if (lines[0] === "---")
    problem(
      r,
      1,
      "front matter, which a page shows as a rule and a heading; start with the review's text",
    );
  let previous = "";
  for (const [i, line] of lines.entries()) {
    readLine(r, i + 1, line, previous);
    previous = line;
  }
  return finish(r);
}
