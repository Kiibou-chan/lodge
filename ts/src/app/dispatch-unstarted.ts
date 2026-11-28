import type { AgentKind } from "#core";
import type { DispatchDeps } from "./dispatch-model.ts";
import type { StartAnswer } from "./runner-hub.ts";

// Why a session lodge placed never started, as lodge's own sentence; the refusal is a code from
// the runner's closed list.
function neverStarted(session: string, answer: Exclude<StartAnswer, { kind: "started" }> | null) {
  const why =
    answer === null
      ? "the session that asked for it had ended"
      : answer.kind === "lost"
        ? "the runner did not answer its start"
        : `the runner refused it (${answer.reason})`;
  return `session ${session} never started: ${why}.`;
}
// Ends a session that never started, which revokes its token, and closes its opening thread; a
// lost start is also stopped on its runner and given up, so its late frames are dropped.
export async function unstarted(
  deps: DispatchDeps,
  b: { readonly project: string; readonly agent: AgentKind; readonly machine: string },
  session: string,
  answer: Exclude<StartAnswer, { kind: "started" }> | null,
  gaveUp: (project: string, session: string) => void,
): Promise<void> {
  if (answer?.kind === "lost") {
    gaveUp(b.project, session);
    if (b.agent !== "cloud") deps.hub.stop(b.machine, session);
  }
  await deps.runs.endRun(b.project, session, null);
  const placed = await deps.placements.ofSession(b.project, session);
  if (placed !== null) await deps.close(b.project, placed.thread, neverStarted(session, answer));
}
