import type { Timers } from "#core";

// Junk lines logged in full per minute; the rest are counted in one line.
const LOGGED = 5;
const INTERVAL = 60_000;
// Junk frames in a row after which the link is closed.
const IN_A_ROW = 100;

// Frames the daemon drops: their log lines at a bounded rate, and when the link has sent too many.
export function junkLog(
  timers: Timers,
  log: (line: string) => void,
): { drop(line: string | null): boolean; good(): void } {
  let logged = 0;
  let counted = 0;
  let row = 0;
  let counting = false;
  const flush = (): void => {
    if (counted > 0) log(`dropped ${counted} more junk frames`);
    logged = 0;
    counted = 0;
    counting = false;
  };
  return {
    // True when the link has now sent too many junk frames in a row.
    drop(line) {
      row++;
      if (line === null) return row >= IN_A_ROW;
      if (!counting) {
        counting = true;
        timers.after(INTERVAL, flush);
      }
      if (logged < LOGGED) {
        logged++;
        log(line);
      } else counted++;
      return row >= IN_A_ROW;
    },
    good() {
      row = 0;
    },
  };
}
