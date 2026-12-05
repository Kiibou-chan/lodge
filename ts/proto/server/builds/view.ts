// A build as its page shows it, folded from its journal and the chat's events about it.
import type {
  BuildEntry,
  BuildView,
  Change,
  CheckName,
  Cost,
  Found,
  Stretch,
  Waiting,
} from "../../shared/build.ts";
import { type CheckpointEntry, checkpointsIn, testerOf, writtenIn } from "./checks/context.ts";
import { clashesIn } from "./clashes.ts";
import { isOutside } from "./files.ts";

type CheckEntry = Extract<BuildEntry, { kind: "check" }>;
type ChoiceEntry = Extract<BuildEntry, { kind: "choice" }>;
export interface Seen {
  readonly run: string;
  readonly entries: readonly BuildEntry[];
  readonly step: BuildView["step"];
  readonly began: string;
  // The chat's event that ended the build, where it ended.
  readonly ended: {
    readonly at: string;
    readonly outcome: "built" | "asks" | "failed";
    readonly text: string;
    readonly branch: string | null;
  } | null;
  readonly stopped: boolean;
  readonly doing: string | null;
  // The paths of the shape of the code that the step writes.
  readonly shape: readonly string[];
  readonly lines: ReadonlyMap<string, number | null>;
  readonly starts: BuildView["starts"];
  readonly running: BuildView["running"];
  // Whether a choice in this area is the author's, where her areas say so.
  readonly hers: (area: string) => boolean;
  readonly records: BuildView["records"];
  readonly rules: BuildView["rules"];
  readonly earlierTests: BuildView["earlierTests"];
}

const keyOf = (point: CheckpointEntry) => `${point.point}:${point.thing ?? ""}`;

// What waits for the author: findings the builder was not sent back to, or that stood after its
// answer; clashes of a rule with her say; and choices in an area of hers. Not while it runs.
function waitingIn(seen: Seen, checks: readonly CheckEntry[]): readonly Waiting[] {
  const { entries } = seen;
  if (seen.ended === null || seen.stopped) return [];
  const points = checkpointsIn(entries);
  const last = new Map(points.map((point) => [keyOf(point), point]));
  const answerTo = (found: Found) =>
    points.findLast((point) => found.id in point.answers)?.answers[found.id] ?? null;
  const finding = (check: CheckName, found: Found): Waiting => ({
    kind: "finding",
    id: found.id,
    check,
    text: found.text,
    about: found.about ?? null,
    answer: answerTo(found),
  });
  const choices = new Map(
    entries.flatMap((entry) => (entry.kind === "choice" ? [[entry.id, entry] as const] : [])),
  );
  const choice = ({ kind: _, at: __, ...entry }: ChoiceEntry, noticed?: string): Waiting => ({
    kind: "choice",
    ...entry,
    noticed: noticed ?? null,
  });
  const done = new Set(
    entries.flatMap((entry) =>
      entry.kind === "kept" || entry.kind === "sent" ? [entry.item] : [],
    ),
  );
  const items = checks.flatMap((check): Waiting[] => {
    const point = points.find((each) => each.id === check.checkpoint);
    const left = point !== undefined && last.get(keyOf(point)) === point;
    return check.found.flatMap((found): Waiting[] => {
      const about = found.choice === undefined ? undefined : choices.get(found.choice);
      if (about) return [choice(about, found.text)];
      return found.about !== undefined || left ? [finding(check.check, found)] : [];
    });
  });
  const byArea = [...choices.values()]
    .filter((entry) => entry.area !== null && seen.hers(entry.area))
    .map((entry) => choice(entry));
  const unique = new Map([...items, ...byArea].map((item) => [item.id, item]));
  return [...unique.values()].filter((item) => !done.has(item.id));
}

// Judging's share of what the build cost: by dollars where every part has them, else by tokens.
function judgingShare(entries: readonly BuildEntry[]): number | null {
  const builder = entries.flatMap((entry) => (entry.kind === "cost" ? [entry.cost] : []));
  const judges = entries.flatMap((entry) =>
    entry.kind === "check" && (entry.cost?.tokens ?? entry.cost?.dollars ?? null) !== null
      ? [entry.cost as Cost]
      : [],
  );
  if (judges.length === 0 || builder.length === 0) return null;
  const sum = (costs: readonly Cost[], key: "tokens" | "dollars") =>
    costs.reduce((total, cost) => total + (cost[key] ?? 0), 0);
  const key = [...builder, ...judges].every((cost) => cost.dollars !== null) ? "dollars" : "tokens";
  const judging = sum(judges, key);
  const total = judging + sum(builder, key);
  return total > 0 ? judging / total : null;
}

// The build's entries as stretches: plain reads, writes, and commands between checkpoints, and
// each checkpoint with its checks.
function stretchesOf(entries: readonly BuildEntry[]): readonly Stretch[] {
  const stretches: Stretch[] = [];
  for (const entry of entries) {
    if (entry.kind === "checkpoint") stretches.push({ kind: "checkpoint", entry, checks: [] });
    else if (entry.kind === "check") {
      const point = stretches.findLast(
        (each) => each.kind === "checkpoint" && each.entry.id === entry.checkpoint,
      );
      if (point?.kind === "checkpoint")
        stretches[stretches.indexOf(point)] = { ...point, checks: [...point.checks, entry] };
    } else if (["began", "cost", "kept", "sent"].includes(entry.kind)) continue;
    else {
      const last = stretches.at(-1);
      if (last?.kind === "plain")
        stretches[stretches.length - 1] = { kind: "plain", entries: [...last.entries, entry] };
      else stretches.push({ kind: "plain", entries: [entry] });
    }
  }
  return stretches;
}

function changesOf(seen: Seen): readonly Change[] {
  const isTest = testerOf(seen.entries);
  const own = new Set(
    checkpointsIn(seen.entries).flatMap((point) => (point.own ? point.files : [])),
  );
  return writtenIn(seen.entries).map((path) => ({
    path,
    lines: seen.lines.get(path) ?? null,
    against: isOutside(path)
      ? "outside"
      : seen.shape.includes(path)
        ? "shape"
        : own.has(path)
          ? "own"
          : isTest(path)
            ? "test"
            : "outside",
  }));
}

export function buildView(seen: Seen): BuildView {
  const { entries, ended } = seen;
  const checks = entries.filter((entry): entry is CheckEntry => entry.kind === "check");
  const lastPoint = checkpointsIn(entries).at(-1);
  const began = entries.find((entry) => entry.kind === "began");
  const result = entries.findLast((entry) => entry.kind === "result");
  const waiting = waitingIn(seen, checks);
  return {
    run: seen.run,
    step: seen.step,
    model: began?.kind === "began" ? began.model : null,
    branch: ended?.branch ?? null,
    began: seen.began,
    ended: ended?.at ?? null,
    outcome: seen.stopped ? "stopped" : (ended?.outcome ?? "running"),
    doing: ended === null ? seen.doing : null,
    report: ended?.text ?? null,
    judging: judgingShare(entries),
    waiting,
    choices: entries.filter((entry): entry is ChoiceEntry => entry.kind === "choice"),
    result: result?.kind === "result" ? result : null,
    checks: lastPoint ? checks.filter((check) => check.checkpoint === lastPoint.id) : [],
    changes: changesOf(seen),
    stretches: stretchesOf(entries),
    starts: seen.starts,
    running: seen.running,
    records: seen.records,
    rules: seen.rules,
    earlierTests: seen.earlierTests,
    clashes: clashesIn(waiting, seen.earlierTests),
  };
}
