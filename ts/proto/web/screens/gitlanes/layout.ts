// Where git's lanes are drawn: time runs left to right, one column for each commit, merge, or
// taking back, spread over the room there is; the main line in the top row and a row under it for
// each part's branch, with a kept run as a short side lane under its part.
import type { GitLanes, Lane } from "../../../shared/gitLanes.ts";
import type { Point } from "../../parts/layout/elk.ts";

// The narrowest and widest a column of time is.
const STEP_LEAST = 34;
const STEP_MOST = 120;
const LEFT = 16;
// A row's height, and the extra height of each kept run under its lane.
const ROW = 52;
const KEPT = 26;
// How far before its first commit a lane leaves the line it forks from.
const LEAD = 40;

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
  readonly kept: boolean;
}
// A row of the drawing, whose name stands at the left of it.
interface Row {
  readonly part: string;
  readonly top: number;
  readonly height: number;
}
export interface LanesLaid {
  readonly width: number;
  readonly height: number;
  readonly rows: readonly Row[];
  readonly main: Rail;
  readonly rails: readonly Rail[];
  readonly dots: readonly Dot[];
  // The places on the main line a merge reached or stopped at.
  readonly marks: readonly (Point & { readonly stopped: boolean; readonly part: string })[];
  readonly joins: readonly Join[];
}

interface Drawn {
  rails: Rail[];
  dots: Dot[];
  marks: LanesLaid["marks"][number][];
  joins: Join[];
}

function laneDrawn(lane: Lane, y: number, xOf: (order: number) => number, laid: Drawn) {
  const orders = [
    ...lane.commits.map((each) => each.order),
    ...lane.merges.map((each) => each.order),
    ...lane.kept.flatMap((run) => run.commits.map((each) => each.order)),
  ];
  if (orders.length === 0) return;
  const start = Math.min(...orders);
  const end = Math.max(...lane.commits.map((each) => each.order), start);
  const lead = Math.min(LEAD, xOf(start) - LEFT);
  const forkX = xOf(start) - lead / 2;
  laid.joins.push({ from: { x: forkX - lead / 2, y: ROW / 2 }, to: { x: forkX, y }, kind: "fork" });
  laid.rails.push({ part: lane.part, y, x1: forkX, x2: xOf(end), kept: false });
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
    const to = { x: xOf(merge.order), y: ROW / 2 };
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
    const x1 = xOf(first) - lead / 2;
    laid.joins.push({ from, to: { x: x1, y: ky }, kind: "fork" });
    laid.rails.push({ part: run.run, y: ky, x1, x2: xOf(last), kept: true });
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
}

// The lanes laid out across `room`, or wider where its columns of time would be too narrow.
export function lanesLaid(lanes: GitLanes, room: number): LanesLaid {
  const share = (room - 2 * LEFT) / Math.max(1, lanes.length);
  const step = Math.min(STEP_MOST, Math.max(STEP_LEAST, share));
  const xOf = (order: number) => LEFT + step * (order + 0.5);
  const laid: Drawn = { rails: [], dots: [], marks: [], joins: [] };
  const rows: Row[] = [{ part: "", top: 0, height: ROW }];
  let top = ROW;
  for (const lane of lanes.lanes) {
    const height = ROW + KEPT * lane.kept.length;
    laneDrawn(lane, top + ROW / 2, xOf, laid);
    rows.push({ part: lane.part, top, height });
    top += height;
  }
  const width = Math.max(room, 2 * LEFT + step * lanes.length);
  return {
    width,
    height: top,
    rows,
    main: { part: "", y: ROW / 2, x1: LEFT, x2: width - LEFT, kept: false },
    ...laid,
  };
}
