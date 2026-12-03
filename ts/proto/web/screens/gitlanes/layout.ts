// Where git's lanes are drawn: time runs left to right, one column for each commit, merge, or
// taking back; the main line at the top and a lane under it for each part's branch, with a kept
// run as a short side lane under its part.
import type { GitLanes, Lane } from "../../../shared/gitLanes.ts";
import type { Point } from "../../parts/layout/elk.ts";

const STEP = 34;
const LEFT = 16;
const MAIN_Y = 34;
const LANE = 56;
const KEPT = 26;
const LABEL = 14;

export interface Dot extends Point {
  readonly id: string;
  readonly step: string;
  readonly name: string;
  readonly kept: boolean;
}
interface Join {
  readonly from: Point;
  readonly to: Point;
  // merged: a merge that went through. stopped: one that stopped. fork: a branch leaving a line.
  readonly kind: "merged" | "stopped" | "fork";
}
export interface Rail {
  readonly part: string;
  readonly y: number;
  readonly x1: number;
  readonly x2: number;
  readonly label: string | null;
  readonly kept: boolean;
}
export interface LanesLaid {
  readonly width: number;
  readonly height: number;
  readonly main: Rail;
  readonly rails: readonly Rail[];
  readonly dots: readonly Dot[];
  // The places on the main line a merge reached or stopped at.
  readonly marks: readonly (Point & { readonly stopped: boolean; readonly part: string })[];
  readonly joins: readonly Join[];
}

const xOf = (order: number) => LEFT + STEP * (order + 1);

function laneDrawn(
  lane: Lane,
  y: number,
  laid: { rails: Rail[]; dots: Dot[]; marks: LanesLaid["marks"][number][]; joins: Join[] },
) {
  const orders = [
    ...lane.commits.map((each) => each.order),
    ...lane.merges.map((each) => each.order),
    ...lane.kept.flatMap((run) => run.commits.map((each) => each.order)),
  ];
  if (orders.length === 0) return y;
  const start = Math.min(...orders);
  const end = Math.max(...lane.commits.map((each) => each.order), start);
  const forkX = xOf(start) - STEP * 0.7;
  laid.joins.push({
    from: { x: forkX - STEP * 0.6, y: MAIN_Y },
    to: { x: forkX, y },
    kind: "fork",
  });
  laid.rails.push({ part: lane.part, y, x1: forkX, x2: xOf(end), label: lane.name, kept: false });
  for (const each of lane.commits)
    laid.dots.push({
      id: `${lane.part}:${each.commit}`,
      x: xOf(each.order),
      y,
      step: each.step,
      name: each.name,
      kept: false,
    });
  for (const merge of lane.merges) {
    const before = lane.commits.filter((each) => each.order < merge.order).at(-1);
    const from = { x: before ? xOf(before.order) : forkX, y };
    const to = { x: xOf(merge.order), y: MAIN_Y };
    const stopped = merge.outcome !== "merged";
    laid.joins.push({ from, to, kind: stopped ? "stopped" : "merged" });
    laid.marks.push({ ...to, stopped, part: lane.part });
  }
  lane.kept.forEach((run, at) => {
    const ky = y + KEPT * (at + 1);
    const base = lane.commits[run.after - 1];
    const from = { x: base ? xOf(base.order) : forkX, y };
    const first = run.commits[0]?.order ?? run.order;
    const last = run.commits.at(-1)?.order ?? run.order;
    laid.joins.push({ from, to: { x: xOf(first) - STEP * 0.5, y: ky }, kind: "fork" });
    laid.rails.push({
      part: run.run,
      y: ky,
      x1: xOf(first) - STEP * 0.5,
      x2: xOf(last),
      label: null,
      kept: true,
    });
    for (const each of run.commits)
      laid.dots.push({
        id: `${run.run}:${each.commit}`,
        x: xOf(each.order),
        y: ky,
        step: each.step,
        name: each.name,
        kept: true,
      });
  });
  return y + LANE + KEPT * lane.kept.length;
}

export function lanesLaid(lanes: GitLanes): LanesLaid {
  const laid = {
    rails: [] as Rail[],
    dots: [] as Dot[],
    marks: [] as LanesLaid["marks"][number][],
    joins: [] as Join[],
  };
  let y = MAIN_Y + LANE + LABEL;
  for (const lane of lanes.lanes) y = laneDrawn(lane, y, laid);
  const width = xOf(lanes.length) + STEP;
  return {
    width,
    height: y - LANE + 24,
    main: { part: "", y: MAIN_Y, x1: LEFT, x2: width - STEP / 2, label: "Main line", kept: false },
    ...laid,
  };
}
