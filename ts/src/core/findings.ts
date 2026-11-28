import {
  type Fence,
  fenceOf,
  hasHtmlHeading,
  headingOf,
  isBlankLine,
  isIndentedHeading,
  isPlainAscii,
  looksLikeSeverity,
  SEVERITY_NAMES,
  severityCell,
  severitySpelled,
  unshownProblem,
} from "./findings-lines.ts";
import { casefold, oneLine, strip } from "./text.ts";
import type { Finding, Severity, WorkflowProblem } from "./workflow.ts";

const ITEM = /^ ?-(?:[ \t]+(.*))?$/u;
const OTHER_MARKER = /^ ?(?:[*+]|[0-9]{1,9}[.)])(?:[ \t]|$)/u;
const UNDERLINE = /^ {0,3}(?:=+|-+)[ \t]*$/u;
const NONE = /^no findings\.?$/u;

interface Section {
  readonly severity: Severity;
  readonly title: string;
  items: number;
  none: number | null;
}
interface Reading {
  readonly findings: Finding[];
  readonly problems: WorkflowProblem[];
  section: Section | null;
  inItem: boolean;
  noneAt: number | null;
  sawNone: boolean;
  fence: (Fence & { readonly line: number }) | null;
}
function problem(reading: Reading, line: number, message: string): void {
  reading.problems.push({ step: null, message: `line ${line}: ${message}` });
}
function addItem(r: Reading, n: number, text: string): void {
  const section = r.section as Section;
  const clean = strip(oneLine(text));
  const none = r.noneAt ?? section.none;
  if (!clean) problem(r, n, "an empty finding");
  else if (none !== null) problem(r, none, "the review says No findings. and lists findings");
  else {
    section.items += 1;
    r.inItem = true;
    r.findings.push({ severity: section.severity, text: clean });
  }
}
function readNone(r: Reading, n: number): void {
  const section = r.section;
  if (r.findings.length > 0 && (section === null || section.items > 0))
    problem(r, n, "the review says No findings. and lists findings");
  else if (section) section.none = n;
  else r.noneAt = n;
  r.sawNone = true;
}
function severityHeading(level: number, indent: number, title: string): Severity | null {
  const word = casefold(title);
  return indent === 0 && level === 2 && word in SEVERITY_NAMES ? (word as Severity) : null;
}
function readHeading(r: Reading, n: number, level: number, title: string): void {
  const severity = severityHeading(level, 0, title);
  if (severity) {
    r.section = { severity, title, items: 0, none: null };
    r.inItem = false;
  } else if (looksLikeSeverity(title))
    problem(
      r,
      n,
      `'${title}' looks like a severity heading; the severities are exactly ## Blocking, ## Important, and ## Minor`,
    );
  else if (level <= 2) {
    r.section = null;
    r.inItem = false;
  } else if (r.section && level === 3) addItem(r, n, title);
}
function readText(r: Reading, n: number, line: string): void {
  const section = r.section,
    item = ITEM.exec(line);
  if (NONE.test(casefold(strip(line)))) readNone(r, n);
  else if (!section) return;
  else if (item) addItem(r, n, item[1] ?? "");
  else if (OTHER_MARKER.test(line))
    problem(r, n, "a finding starts with - or ###, not another list marker");
  else if (!r.inItem && strip(line))
    problem(
      r,
      n,
      `text under ## ${section.title} that is not a finding; a finding is a line starting - or a ### heading`,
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
  if (r.fence) {
    if (!isBlankLine(line) && indentOf(line) < r.fence.indent)
      problem(
        r,
        n,
        "a line inside a code fence indented less than the fence; a page may end the fence there",
      );
    else if (
      fence &&
      fence.indent <= 3 &&
      fence.mark.startsWith(r.fence.mark) &&
      !strip(fence.info)
    )
      r.fence = null;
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
  else r.fence = { ...fence, line: n };
  return true;
}
// What a page may read differently from lodge in a line outside a fence.
function structureProblem(line: string, previous: string): string | null {
  const heading = headingOf(line);
  const exact = heading && severityHeading(heading.level, heading.indent, heading.title);
  const spelled = exact ? null : severitySpelled(line);
  const cell = severityCell(line);
  if (line.includes("<!--")) return "an HTML comment, which a page does not show";
  if (hasHtmlHeading(line)) return "an HTML heading; write headings with #";
  if (isIndentedHeading(line))
    return "a heading indented four or more spaces, which a page may read inside a list item; start headings at the line's start";
  if (heading && !isPlainAscii(heading.title))
    return "a heading holding & or a character outside plain ASCII; write headings in plain ASCII";
  if (spelled)
    return `a line that reads as ${SEVERITY_NAMES[spelled]}, which only the heading ## ${SEVERITY_NAMES[spelled]} at the start of a line gives`;
  if (cell)
    return `a table cell that reads as ${SEVERITY_NAMES[cell]}; findings go under ## ${SEVERITY_NAMES[cell]} as - lines`;
  if (UNDERLINE.test(line) && strip(previous) && !headingOf(previous))
    return "a heading underlined with = or -; write headings with #";
  return null;
}
function readLine(r: Reading, n: number, line: string, previous: string): void {
  if (readFence(r, n, line)) return;
  const found = structureProblem(line, previous);
  const heading = headingOf(line);
  if (found) problem(r, n, found);
  else if (heading) readHeading(r, n, heading.level, heading.title);
  else readText(r, n, line);
}
// The findings a review lists under ## Blocking, ## Important, and ## Minor, or the reasons it is
// refused; a review with none says No findings.
export function parseFindings(text: string): readonly Finding[] | readonly WorkflowProblem[] {
  const r: Reading = {
    findings: [],
    problems: [],
    section: null,
    inItem: false,
    noneAt: null,
    sawNone: false,
    fence: null,
  };
  const lines = (text.startsWith("﻿") ? text.slice(1) : text).split(/\r\n?|\n/u);
  for (const [i, line] of lines.entries()) {
    const unshown = unshownProblem(line);
    if (unshown) problem(r, i + 1, unshown);
  }
  if (r.problems.length > 0) return r.problems;
  let previous = "";
  for (const [i, line] of lines.entries()) {
    readLine(r, i + 1, line, previous);
    previous = line;
  }
  if (r.fence) problem(r, r.fence.line, "a code fence that is never closed");
  if (r.problems.length > 0) return r.problems;
  if (r.findings.length === 0 && !r.sawNone)
    return [{ step: null, message: "the review lists no findings and does not say No findings." }];
  return r.findings;
}
