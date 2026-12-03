import {
  RUN_KINDS,
  type RunKind,
  type RunRead,
  type Sum,
  sumOf,
} from "../../../shared/runCosts.ts";
import { MODEL_NAMES, ranWords } from "../../../shared/sessions.ts";
import { judgingShare, KIND_WORDS, runsWords } from "./words.ts";

// One bar: its label, a line under it, its parts by kind, and the whole.
export interface BarRow {
  readonly key: string;
  readonly label: string;
  readonly note: string | null;
  readonly segments: readonly { readonly kind: RunKind; readonly sum: Sum }[];
  readonly total: Sum;
  // For a step: how many builds it had.
  readonly builds: number;
}
export interface StepGroup {
  readonly part: string;
  readonly label: string;
  readonly rows: readonly BarRow[];
}

const OUTSIDE = "";
function barOf(key: string, label: string, runs: readonly RunRead[], note: string | null): BarRow {
  const segments = RUN_KINDS.flatMap((kind) => {
    const own = runs.filter((run) => run.kind === kind);
    return own.length > 0 ? [{ kind, sum: sumOf(own) }] : [];
  });
  const builds = new Set(runs.flatMap((run) => (run.kind === "building" ? [run.build] : [])));
  return { key, label, note, segments, total: sumOf(runs), builds: builds.size };
}
function grouped<K>(runs: readonly RunRead[], key: (run: RunRead) => K): Map<K, RunRead[]> {
  const groups = new Map<K, RunRead[]>();
  for (const run of runs) {
    const at = key(run);
    groups.set(at, [...(groups.get(at) ?? []), run]);
  }
  return groups;
}
const nameIn = (names: Readonly<Record<string, string>>, id: string) => names[id] ?? id;

// A bar for each part, and one for what belongs to no part: the project's chat and its checks.
export function byPart(runs: readonly RunRead[], names: Readonly<Record<string, string>>) {
  return [...grouped(runs, (run) => run.part ?? OUTSIDE)].map(([part, own]) =>
    part === OUTSIDE
      ? barOf("outside", "Outside the parts", own, "The project's chat and its checks")
      : barOf(part, nameIn(names, part), own, null),
  );
}

// What a step's builders ran with, in order, and what judging cost beside building.
function builtWith(runs: readonly RunRead[]): string | null {
  const builders = runs.filter((run) => run.kind === "building");
  const ran = builders.map((run) =>
    run.model === null ? "model not noted" : ranWords({ model: run.model, effort: run.effort }),
  );
  const share = judgingShare(sumOf(builders), sumOf(runs.filter((run) => run.kind === "judging")));
  const words = [ran.length > 0 ? `Built with ${ran.join(", then ")}` : null, share];
  const said = words.filter((each) => each !== null).join(". ");
  return said === "" ? null : `${said}.`;
}

// A bar for each step that was built, under its part.
export function bySteps(
  runs: readonly RunRead[],
  names: Readonly<Record<string, string>>,
): readonly StepGroup[] {
  const built = runs.filter((run) => run.step !== null);
  return [...grouped(built, (run) => run.part ?? OUTSIDE)].map(([part, own]) => ({
    part,
    label: part === OUTSIDE ? "Not in a part" : nameIn(names, part),
    rows: [...grouped(own, (run) => run.step as string)].map(([step, runsOf]) =>
      barOf(step, nameIn(names, step), runsOf, builtWith(runsOf)),
    ),
  }));
}

// A bar for each kind of run, with the models it ran on.
export function byKind(runs: readonly RunRead[]): readonly BarRow[] {
  const kinds = grouped(runs, (run) => run.kind);
  return RUN_KINDS.flatMap((kind) => {
    const own = kinds.get(kind);
    if (!own) return [];
    const models = [...grouped(own, (run) => run.model ?? "")].map(
      ([model, ran]) =>
        `${model === "" ? "Model not noted" : (MODEL_NAMES[model] ?? model)}: ${runsWords(ran.length)}`,
    );
    return [barOf(kind, KIND_WORDS[kind], own, models.join(" · "))];
  });
}
