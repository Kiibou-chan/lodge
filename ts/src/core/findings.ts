import { casefold, oneLine, strip, suppliedLines } from "./text.ts";
import type { Finding, Severity, WorkflowProblem } from "./workflow.ts";

const SEVERITIES: ReadonlySet<string> = new Set(["blocking", "important", "minor"]);
// Line breaks splitLines honours that a page shows as nothing or as a space.
const UNSHOWN_BREAKS: ReadonlySet<number> = new Set([11, 12, 28, 29, 30, 133, 8232, 8233]);
const LONE_SURROGATE = /\p{Cs}/u;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/u;
const FENCE = /^ {0,3}(`{3,}|~{3,})/u;
const CLOSING_FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/u;
const ITEM = /^ ?-(?:[ \t]+(.*))?$/u;
const OTHER_MARKER = /^ ?(?:[*+]|[0-9]{1,9}[.)])(?:[ \t]|$)/u;
const UNDERLINE = /^ {0,3}(?:=+|-+)[ \t]*$/u;
const LOOKS_LIKE =
  /(?<![\p{L}\p{N}])(?:block|critical|major|important|minor|nit|sever|finding|issue)/u;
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
  fence: { readonly mark: string; readonly line: number } | null;
}
function problem(reading: Reading, line: number, message: string): void {
  reading.problems.push({ step: null, message: `line ${line}: ${message}` });
}
function severityOf(level: number, title: string): Severity | null {
  const word = casefold(title);
  return level === 2 && SEVERITIES.has(word) ? (word as Severity) : null;
}
function readHeading(r: Reading, n: number, level: number, title: string): void {
  if (r.section && level >= 3) {
    if (level === 3) addItem(r, n, title);
    return;
  }
  const severity = severityOf(level, title);
  if (severity) {
    r.section = { severity, title, items: 0, none: null };
    r.inItem = false;
    return;
  }
  if (LOOKS_LIKE.test(casefold(title)))
    problem(
      r,
      n,
      `'${title}' looks like a severity heading; the severities are exactly ## Blocking, ## Important, and ## Minor`,
    );
  if (level <= 2) {
    r.section = null;
    r.inItem = false;
  }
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
function readFence(r: Reading, n: number, line: string): boolean {
  if (r.fence) {
    const closing = CLOSING_FENCE.exec(line)?.[1];
    if (closing?.startsWith(r.fence.mark)) r.fence = null;
    return true;
  }
  const opening = FENCE.exec(line)?.[1];
  if (opening) r.fence = { mark: opening, line: n };
  return opening !== undefined;
}
function readLine(r: Reading, n: number, line: string, previous: string): void {
  const heading = HEADING.exec(line);
  if (readFence(r, n, line)) return;
  if (line.includes("<!--")) problem(r, n, "an HTML comment, which a page does not show");
  else if (UNDERLINE.test(line) && strip(previous) && !HEADING.test(previous))
    problem(r, n, "a heading underlined with = or -; write headings with #");
  else if (heading) readHeading(r, n, (heading[1] as string).length, strip(heading[2] ?? ""));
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
  const raw = text.split(/\r\n?|\n/u);
  const lines = suppliedLines(text);
  for (const [i, line] of raw.entries()) {
    if ([...line].some((ch) => UNSHOWN_BREAKS.has(ch.codePointAt(0) as number)))
      problem(r, i + 1, "a line break other than a newline, which a page does not show");
    else if (LONE_SURROGATE.test(line)) problem(r, i + 1, "bytes that are not UTF-8");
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
