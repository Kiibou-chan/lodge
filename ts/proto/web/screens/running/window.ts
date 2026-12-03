// The stretch of time the lanes show, and where a time falls on a track of a given width.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const SPANS = [
  { id: "1h", title: "1 hour", ms: HOUR },
  { id: "6h", title: "6 hours", ms: 6 * HOUR },
  { id: "1d", title: "1 day", ms: DAY },
  { id: "7d", title: "1 week", ms: 7 * DAY },
] as const;
export type SpanId = (typeof SPANS)[number]["id"];
export const spanOf = (id: SpanId) => SPANS.find((span) => span.id === id)?.ms ?? HOUR;

// A share of the span stays free right of now, so that the line for now is not at the edge.
const AHEAD = 0.04;

export interface Window {
  readonly from: number;
  readonly to: number;
}
// The window that ends at `end`, or around now where it follows now.
export function windowOf(span: number, end: number | null, now: number): Window {
  const to = end ?? now + span * AHEAD;
  return { from: to - span, to };
}

export const xOf = (time: number, window: Window, width: number) =>
  ((time - window.from) / (window.to - window.from)) * width;

const STEPS = [
  5 * MINUTE,
  10 * MINUTE,
  15 * MINUTE,
  30 * MINUTE,
  HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
  2 * DAY,
];
const TICK_PX = 90;

// The times the axis marks: on round steps, about one every 90 pixels.
export function ticksOf(window: Window, width: number): number[] {
  const span = window.to - window.from;
  const wanted = span / Math.max(1, width / TICK_PX);
  const step = STEPS.find((each) => each >= wanted) ?? DAY * 7;
  // Local midnight is the base, so that hours fall on round local times.
  const base = new Date(window.from);
  base.setHours(0, 0, 0, 0);
  const first = base.getTime() + Math.ceil((window.from - base.getTime()) / step) * step;
  const ticks: number[] = [];
  for (let tick = first; tick <= window.to; tick += step) ticks.push(tick);
  return ticks;
}

// A tick as the axis writes it: the time of day, and the date where a day starts.
export function tickLabel(tick: number): string {
  const date = new Date(tick);
  if (date.getHours() === 0 && date.getMinutes() === 0)
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
// A stretch of time in hours and minutes, such as "3 h 20 min".
export function lengthOf(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / MINUTE));
  if (minutes < 1) return "under a minute";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
export const clock = (at: string) =>
  new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
