import type { CheckpointKind, JudgedCheck } from "../../../shared/build.ts";

// When each check that needs a model runs, where nothing else is set: the tests are judged once
// they are written, the rest at the end of the step.
const DEFAULTS: Readonly<Record<JudgedCheck, CheckpointKind | "off">> = {
  "tests-judged": "tests",
  agreed: "step",
  "earlier-work": "step",
  "rules-choices": "step",
};

// The checkpoint at which a check that needs a model runs in a project, or "off". Settings will
// read the project's choice here; until then every project has the defaults.
export const timingOf = (_project: string, check: JudgedCheck): CheckpointKind | "off" =>
  DEFAULTS[check];

// Whose an area of a project is: the author's, the session's, or not set, where the judge of
// rules and choices says whether a choice in it is hers. Settings will read her areas here.
export const areaOwner = (_project: string, _area: string): "author" | "session" | null => null;
