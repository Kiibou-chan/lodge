import type { HeldUp } from "../../shared/holdsUp.ts";
import type { Lane } from "../../shared/lanes.ts";
import { call } from "./client.ts";

export type { Follower, HeldUp } from "../../shared/holdsUp.ts";
export type { Ask, Bar, Lane, LaneCall } from "../../shared/lanes.ts";

const scoped = (project: string | null) => (project === null ? {} : { project });

// Every session of one project, or of all of them, as a lane over time.
export const readLanes = (project: string | null) =>
  call<readonly Lane[]>("lanes-read", scoped(project));
// What each proposal that waits for the author holds up.
export const readHoldsUp = (project: string | null) =>
  call<readonly HeldUp[]>("waiting-holds", scoped(project));
