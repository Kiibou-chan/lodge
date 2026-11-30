import { stamp } from "./stamp.ts";

const UNITS: readonly (readonly [number, string])[] = [
  [60, "min"],
  [24, "h"],
  [7, "d"],
  [Number.POSITIVE_INFINITY, "wk"],
];

function ageOf(at: string, now = Date.now()): string {
  let value = Math.max(0, (now - Date.parse(at)) / 60_000);
  if (Number.isNaN(value)) return at;
  if (value < 1) return "now";
  for (const [size, unit] of UNITS) {
    if (value < size) return `${Math.floor(value)} ${unit}`;
    value /= size;
  }
  return at;
}

interface Props {
  readonly at: string;
  // Says "3 h ago" where the age follows a verb, and "just now" for the shortest.
  readonly ago?: boolean;
}
export function Age({ at, ago }: Props) {
  const age = ageOf(at);
  return (
    <time class="age" dateTime={at} title={stamp(at)}>
      {ago ? (age === "now" ? "just now" : `${age} ago`) : age}
    </time>
  );
}
