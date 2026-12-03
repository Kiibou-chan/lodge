// The loop of a build on one line of time: what the builder read, wrote, and ran, its
// checkpoints with what the checks found, and each fix from a finding to the checkpoint after.
import type { BuildEntry, BuildView } from "../../../shared/build.ts";

export type MarkKind = "read" | "write" | "run" | "failed" | "call" | "checkpoint";
export interface TimeMark {
  readonly kind: MarkKind;
  readonly x: number;
  readonly text: string;
  // For a checkpoint: how many findings its checks had.
  readonly found: number;
}
export interface Fix {
  readonly from: number;
  readonly to: number;
  readonly files: readonly string[];
  // What the builder was told: the findings of the checkpoint the fix answers.
  readonly findings: readonly string[];
}

const GAP = 9;
const PER_MINUTE = 14;

function markOf(entry: BuildEntry): Omit<TimeMark, "x"> | null {
  switch (entry.kind) {
    case "read":
    case "search":
      return { kind: "read", text: `Read ${entry.path}`, found: 0 };
    case "write":
      return { kind: "write", text: `Wrote ${entry.path}`, found: 0 };
    case "command":
      return { kind: "run", text: `Ran ${entry.command.split("\n")[0]}`, found: 0 };
    case "choice":
      return { kind: "call", text: `Chose: ${entry.text}`, found: 0 };
    case "result":
      return { kind: "call", text: "Said what exists now", found: 0 };
    default:
      return null;
  }
}

// The line stretched to the length it has: minutes are spread to fill it, and marks closer than
// the gap are pushed apart, which can make the line longer than it was given.
export function timelineOf(view: BuildView, across: number) {
  let perMinute = PER_MINUTE;
  let laid = laidAt(view, perMinute);
  for (let tries = 0; tries < 6 && across > 0 && Math.abs(laid.width - across) > 1; tries++) {
    perMinute *= across / laid.width;
    laid = laidAt(view, perMinute);
  }
  return { marks: laid.marks, fixes: fixesOf(view, laid.pointAt), width: laid.width };
}

function laidAt(view: BuildView, perMinute: number) {
  const start = Date.parse(view.began);
  const marks: TimeMark[] = [];
  const pointAt = new Map<string, number>();
  let last = -GAP;
  const place = (at: string) => {
    last = Math.max(((Date.parse(at) - start) / 60000) * perMinute, last + GAP);
    return last;
  };
  for (const stretch of view.stretches) {
    if (stretch.kind === "checkpoint") {
      const { entry, checks } = stretch;
      const x = place(entry.at);
      pointAt.set(entry.id, x);
      const found = checks.reduce((sum, check) => sum + check.found.length, 0);
      const name = entry.point === "step" ? "the step" : (entry.thing ?? "");
      marks.push({ kind: "checkpoint", x, text: `Checkpoint: ${entry.point} of ${name}`, found });
      continue;
    }
    const outputs = new Map(
      stretch.entries.flatMap((entry) =>
        entry.kind === "output" ? [[entry.use, entry.failed] as const] : [],
      ),
    );
    for (const entry of stretch.entries) {
      const mark = markOf(entry);
      if (!mark) continue;
      const failed = entry.kind === "command" && outputs.get(entry.use) === true;
      marks.push({ ...mark, kind: failed ? "failed" : mark.kind, x: place(entry.at) });
    }
  }
  return { marks, pointAt, width: last + GAP };
}

// Each checkpoint whose checks found something and that came round again: the writes between.
function fixesOf(view: BuildView, pointAt: ReadonlyMap<string, number>): readonly Fix[] {
  const points = view.stretches.flatMap((each, at) =>
    each.kind === "checkpoint" ? [{ at, ...each }] : [],
  );
  return points.flatMap((point) => {
    const findings = point.checks.flatMap((check) => check.found.map((found) => found.text));
    const next = points.find(
      (each) =>
        each.at > point.at &&
        each.entry.point === point.entry.point &&
        each.entry.thing === point.entry.thing,
    );
    if (findings.length === 0 || !next) return [];
    const files = view.stretches
      .slice(point.at + 1, next.at)
      .flatMap((each) =>
        each.kind === "plain"
          ? each.entries.flatMap((entry) => (entry.kind === "write" ? [entry.path] : []))
          : [],
      );
    return [
      {
        from: pointAt.get(point.entry.id) ?? 0,
        to: pointAt.get(next.entry.id) ?? 0,
        files: [...new Set(files)],
        findings,
      },
    ];
  });
}
