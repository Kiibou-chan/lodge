const two = (n: number) => String(n).padStart(2, "0");

// A time as `2026-11-30 14:05` in the reader's own time zone.
export function stamp(at: string): string {
  const time = new Date(at);
  if (Number.isNaN(time.getTime())) return at;
  const day = `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())}`;
  return `${day} ${two(time.getHours())}:${two(time.getMinutes())}`;
}

// A time as `14:05` where it is today, and as `stamp` writes it on any other day.
export function clock(at: string, now = new Date()): string {
  const whole = stamp(at);
  const today = stamp(now.toISOString()).slice(0, 10);
  return whole.startsWith(today) ? whole.slice(11) : whole;
}
