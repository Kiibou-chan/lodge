// The checks of a build as a grid, checkpoints across and checks down, and what became of each
// finding over its two rounds.
import type { BuildEntry, BuildView, CheckName, Found } from "../../../shared/build.ts";
import { CHECK_WORDS } from "./words.ts";

type Point = Extract<BuildEntry, { kind: "checkpoint" }>;
type Check = Extract<BuildEntry, { kind: "check" }>;
export interface Column {
  readonly point: Point;
  readonly checks: ReadonlyMap<CheckName, Check>;
}
// One step of a finding's way: found, answered or fixed, found again or gone, waits for her.
export interface StoryStep {
  readonly kind: "found" | "answered" | "fixed" | "again" | "gone" | "waits";
  readonly text: string;
}

const ORDER = Object.keys(CHECK_WORDS) as CheckName[];

export function gridOf(view: BuildView) {
  const columns: Column[] = view.stretches.flatMap((each) =>
    each.kind === "checkpoint"
      ? [{ point: each.entry, checks: new Map(each.checks.map((check) => [check.check, check])) }]
      : [],
  );
  const ran = new Set(columns.flatMap((column) => [...column.checks.keys()]));
  return { columns, rows: ORDER.filter((check) => ran.has(check)) };
}

const pointName = (point: Point) =>
  point.point === "step"
    ? "the step's checkpoint"
    : `the checkpoint “${point.point === "tests" ? "tests of " : ""}${point.thing ?? ""}”`;

// What became of a finding of a check at a checkpoint: what the builder did before the same
// checkpoint came round again, and what the check found then.
export function storyOf(
  view: BuildView,
  columns: readonly Column[],
  at: number,
  check: CheckName,
  found: Found,
): readonly StoryStep[] {
  const column = columns[at];
  if (!column) return [];
  const story: StoryStep[] = [{ kind: "found", text: `Found at ${pointName(column.point)}` }];
  const nextAt = columns.findIndex(
    (each, index) =>
      index > at &&
      each.point.point === column.point.point &&
      each.point.thing === column.point.thing,
  );
  const next = columns[nextAt];
  if (next) {
    const between = view.stretches.slice(
      view.stretches.findIndex((each) => each.kind === "checkpoint" && each.entry === column.point),
      view.stretches.findIndex((each) => each.kind === "checkpoint" && each.entry === next.point),
    );
    const files = [
      ...new Set(
        between.flatMap((each) =>
          each.kind === "plain"
            ? each.entries.flatMap((entry) => (entry.kind === "write" ? [entry.path] : []))
            : [],
        ),
      ),
    ];
    if (files.length > 0) story.push({ kind: "fixed", text: `Changed ${files.join(", ")}` });
    const answer = next.point.answers[found.id];
    if (answer !== undefined) story.push({ kind: "answered", text: `Answered: ${answer}` });
    const again = next.checks.get(check);
    if (again?.found.some((each) => each.id === found.id))
      story.push({ kind: "again", text: "Found again" });
    else if (again) story.push({ kind: "gone", text: "Gone" });
  }
  if (view.waiting.some((item) => item.id === found.id))
    story.push({ kind: "waits", text: "Waits for you" });
  return story;
}
