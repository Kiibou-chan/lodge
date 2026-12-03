// Where each entry of the log and each point to go back to sits on the time line. Entries are
// spaced by the time between them, within bounds, so that a busy minute stays readable and a
// quiet night does not stretch the line; a long pause is marked.
import type { BackPoint, TimelineEntry } from "../../api/timeline.ts";

export type Mark =
  | { readonly kind: "entry"; readonly entry: TimelineEntry; readonly x: number }
  | { readonly kind: "back"; readonly point: BackPoint; readonly x: number };
interface Label {
  readonly x: number;
  readonly text: string;
}

// Room at the left for the names of the rows.
const START = 80;
const PX_PER_MINUTE = 3;
const NEAREST = 14;
const FARTHEST = 90;
const LABEL_GAP = 64;
const END = 40;

const clock = (at: number) =>
  new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const day = (at: number) =>
  new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function stripOf(entries: readonly TimelineEntry[], back: readonly BackPoint[]) {
  const all = [
    ...entries.map((entry) => ({ kind: "entry" as const, entry, at: Date.parse(entry.at) })),
    ...back.map((point) => ({ kind: "back" as const, point, at: Date.parse(point.at) })),
  ].sort((a, b) => a.at - b.at);
  const marks: Mark[] = [];
  const labels: Label[] = [];
  let x = START;
  let last: number | null = null;
  let labelled = Number.NEGATIVE_INFINITY;
  for (const each of all) {
    if (last !== null) {
      const minutes = (each.at - last) / 60_000;
      x += Math.min(FARTHEST, Math.max(NEAREST, minutes * PX_PER_MINUTE));
    }
    const newDay = last === null || day(each.at) !== day(last);
    if (newDay || x - labelled >= LABEL_GAP) {
      labels.push({ x, text: newDay ? `${day(each.at)} ${clock(each.at)}` : clock(each.at) });
      labelled = x;
    }
    marks.push(
      each.kind === "entry"
        ? { kind: "entry", entry: each.entry, x }
        : { kind: "back", point: each.point, x },
    );
    last = each.at;
  }
  return { marks, labels, width: x + END };
}
