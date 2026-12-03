import type { GoBack, GoBackTree, Timeline } from "../../shared/timeline.ts";
import { call } from "./client.ts";

export type { BackPoint, Branch, GoBack, Timeline, TimelineEntry } from "../../shared/timeline.ts";

export const readTimeline = (project: string) => call<Timeline>("log-timeline", { project });
// What going back takes with it, as a tree, before anything goes.
export const readGoBackTree = (project: string, what: GoBack) =>
  call<GoBackTree>("log-tree", { project, what });
