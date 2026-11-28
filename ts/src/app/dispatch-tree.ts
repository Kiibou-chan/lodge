import type { EndReason } from "#core";
import type { EndRun } from "./dispatch-runs.ts";
import { Conflict } from "./errors.ts";
import type { Placement, Placements } from "./placements.ts";
import type { Actor } from "./ports.ts";
import type { RunnerHub } from "./runner-hub.ts";
import type { StartItems } from "./start-items.ts";

export interface TreeDeps {
  readonly hub: RunnerHub;
  readonly placements: Placements;
  readonly items: StartItems;
  readonly endRun: EndRun;
}
// How a session ended: stopped by an actor, or ended by its runner or by lodge.
export type TreeEnd = "stopped" | "ended";
// End the session named, ended or live, and every live session below it: each run not yet ended
// ended as by, each local one stopped on its runner (the named one only when stopNamed), the open
// starts each asked for closed as ended, and each one's started item closed as how. Ending a tree
// again ends only what is still open. reason, the agent's own words, goes on the named session's
// run only. Answers the sessions of the tree, the named one first.
export async function endTree(
  deps: TreeDeps,
  project: string,
  named: Placement,
  by: Actor | null,
  how: TreeEnd,
  stopNamed: boolean,
  reason: EndReason | null = null,
): Promise<readonly string[]> {
  const ended = [named, ...(await deps.placements.below(project, named.session))];
  for (const placement of ended) {
    if (placement.kind !== "cloud" && (stopNamed || placement !== named))
      deps.hub.stop(placement.machine, placement.session);
    const own = placement === named ? reason : null;
    await endedOnce(deps.endRun, project, placement.session, by, own);
  }
  const sessions = new Set(ended.map((p) => p.session));
  for (const item of await deps.items.open(project)) {
    const close =
      item.kind === "start"
        ? sessions.has(item.starter) && "ended"
        : item.session !== null && sessions.has(item.session) && how;
    if (close) await deps.items.close(project, item.id, close, by ?? undefined);
  }
  return [...sessions];
}
async function endedOnce(
  endRun: EndRun,
  project: string,
  session: string,
  by: Actor | null,
  reason: EndReason | null,
) {
  try {
    await endRun(project, session, by, reason);
  } catch (error) {
    if (!(error instanceof Conflict)) throw error;
  }
}
