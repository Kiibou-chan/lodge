const two = (n: number) => String(n).padStart(2, "0");

// A time as `2026-11-30 14:05` in the reader's own time zone.
export function stamp(at: string): string {
  const time = new Date(at);
  if (Number.isNaN(time.getTime())) return at;
  const day = `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())}`;
  return `${day} ${two(time.getHours())}:${two(time.getMinutes())}`;
}
