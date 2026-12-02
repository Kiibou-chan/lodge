const SECOND_MS = 1000;
const MINUTE_S = 60;

// A stretch of time as minutes and seconds, such as 1:42.
export function elapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / SECOND_MS));
  return `${Math.floor(seconds / MINUTE_S)}:${String(seconds % MINUTE_S).padStart(2, "0")}`;
}
