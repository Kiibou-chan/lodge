import type { EndRun } from "./dispatch-runs.ts";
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
// End the live session named and every live session below it: each run ended as by, each local
// one stopped on its runner (the named one only when stopNamed), the open starts each asked for
// closed as ended, and each one's started item closed as how. Answers the sessions ended, the
// named one first.
export async function endTree(
  deps: TreeDeps,
  project: string,
  named: Placement,
  by: Actor | null,
  how: TreeEnd,
  stopNamed: boolean,
): Promise<readonly string[]> {
  const ended = [named, ...(await deps.placements.below(project, named.session))];
  for (const placement of ended) {
    if (placement.kind !== "cloud" && (stopNamed || placement !== named))
      deps.hub.stop(placement.machine, placement.session);
    await deps.endRun(project, placement.session, by);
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
