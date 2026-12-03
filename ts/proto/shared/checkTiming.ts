// When each check that needs a model runs in a build: at a kind of checkpoint, or not at all. A
// setting for a project or for all projects; the server and the page both read the names here.
import type { CheckpointKind, JudgedCheck } from "./build.ts";

export type Timing = CheckpointKind | "off";
export const TIMINGS: readonly Timing[] = ["tests", "thing", "step", "off"];

const CHECK_PREFIX = "check.";
export const timingKey = (check: JudgedCheck) => `${CHECK_PREFIX}${check}.when`;

// Where nothing is set: the tests are judged once they are written, the rest at the end of the
// step.
export const DEFAULT_TIMING: Readonly<Record<JudgedCheck, Timing>> = {
  "tests-judged": "tests",
  agreed: "step",
  "earlier-work": "step",
  "rules-choices": "step",
};

// The default of a key of check timing; null for any other key.
export function timingFallback(key: string): Timing | null {
  const check = Object.keys(DEFAULT_TIMING).find(
    (each) => timingKey(each as JudgedCheck) === key,
  ) as JudgedCheck | undefined;
  return check === undefined ? null : DEFAULT_TIMING[check];
}
