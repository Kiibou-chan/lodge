import { instant, isStamp } from "./stamps.ts";
import { END_STEP, type Flag, type StepPosition } from "./workflow.ts";

const FIX_ROUND_FLAGGED = 3;
const MINUTE_MS = 60_000;

/** @public */
// A fix step entered three times or more, and a run not ended whose last heartbeat or report is
// older than `silentAfter` minutes before the stamp `now`, or does not read as a stamp.
export function flagsOf(
  position: StepPosition,
  fixSteps: ReadonlySet<string>,
  runs: readonly { readonly run: string; readonly last: string }[],
  now: string,
  silentAfter: number,
): readonly Flag[] {
  const rounds: Flag[] = [...fixSteps]
    .filter((step) => step !== END_STEP && (position.entries[step] ?? 0) >= FIX_ROUND_FLAGGED)
    .map((step) => ({ kind: "fix-round", step, round: position.entries[step] ?? 0 }));
  const silent: Flag[] = runs
    .filter(({ last }) => !isStamp(last) || instant(now) - instant(last) > silentAfter * MINUTE_MS)
    .map(({ run, last }) => ({ kind: "silent", run, since: last }));
  return [...rounds, ...silent];
}
