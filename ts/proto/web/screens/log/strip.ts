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

// The marks spread over `room` where they would end short of it, keeping the spaces between them
// in proportion.
export function stripOf(
  entries: readonly TimelineEntry[],
  back: readonly BackPoint[],
  room: number,
) {
  const all = [
    ...entries.map((entry) => ({ kind: "entry" as const, entry, at: Date.parse(entry.at) })),
    ...back.map((point) => ({ kind: "back" as const, point, at: Date.parse(point.at) })),
  ].sort((a, b) => a.at - b.at);
  const offsets: number[] = [];
  let offset = 0;
  all.forEach((each, at) => {
    const before = all[at - 1];
    if (before) {
      const minutes = (each.at - before.at) / 60_000;
      offset += Math.min(FARTHEST, Math.max(NEAREST, minutes * PX_PER_MINUTE));
    }
    offsets.push(offset);
  });
  const stretch = offset > 0 ? Math.max(1, (room - START - END) / offset) : 1;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  let labelled = Number.NEGATIVE_INFINITY;
  all.forEach((each, at) => {
    const x = START + (offsets[at] ?? 0) * stretch;
    const before = all[at - 1];
    const newDay = !before || day(each.at) !== day(before.at);
    if (newDay || x - labelled >= LABEL_GAP) {
      labels.push({ x, text: newDay ? `${day(each.at)} ${clock(each.at)}` : clock(each.at) });
      labelled = x;
    }
    marks.push(
      each.kind === "entry"
        ? { kind: "entry", entry: each.entry, x }
        : { kind: "back", point: each.point, x },
    );
  });
  return { marks, labels, width: Math.max(room, START + offset * stretch + END) };
}
