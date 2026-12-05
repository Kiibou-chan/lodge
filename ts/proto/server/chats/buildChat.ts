// What the chats do for a plan's build beside its coordinator's calls: the author starts it, a
// builder that ended wakes it, and its turns read the sessions' settings as the coordinator's.
import { buildingOf, buildOf, buildThread, isBuildThread } from "../../shared/building.ts";
import { wokenBy } from "../../shared/buildWake.ts";
import { planningOf } from "../../shared/plans.ts";
import { forCoordinator } from "../builds/refusals.ts";
import { type BuildHands, buildCall } from "./buildCalls.ts";
import { withoutNote } from "./buildNotes.ts";
import { type ChatLog, threadOf } from "./log.ts";

interface Builds {
  readonly coordinate: BuildHands["build"];
  readonly back: BuildHands["back"];
  readonly accept: BuildHands["accept"];
}
// What the coordinator does in a project's build, where `without` says whether it runs without the
// author.
export const buildHands = (builds: () => Builds, without: BuildHands["without"]): BuildHands => ({
  build: (project, step) => told(builds().coordinate(project, step)),
  back: (project, step, text) => told(builds().back(project, step, text)),
  accept: (project, step, why) => told(builds().accept(project, step, why)),
  without,
});
const told = (done: Promise<void>) =>
  done.catch((error: unknown) => {
    throw new Error(forCoordinator(error instanceof Error ? error.message : String(error)));
  });

// The kind of session a turn of a chat is, and the plan whose settings it reads.
export const turnKindOf = (thread: string | null) =>
  thread === null ? "chat" : isBuildThread(thread) ? "coordinator" : "planning";
export const turnPlanOf = (thread: string | null) =>
  (isBuildThread(thread) ? buildOf(thread) : thread) ?? undefined;
// What a turn is told beside its note: how the build runs in a build chat, the plan's settings in a
// plan's chat.
export const toldOf = (
  thread: string | null,
  note: string,
  project: string,
  { without, plan }: { without: (project: string) => boolean; plan: (project: string) => string },
) =>
  thread === null
    ? note
    : isBuildThread(thread)
      ? note + withoutNote(without(project))
      : note + plan(project);

interface Turns {
  readonly start: (log: ChatLog, text: string) => void;
}
interface Deps {
  readonly build?: BuildHands | undefined;
  readonly runTurn?: unknown;
  readonly seeders: ReadonlyMap<string, unknown>;
}
export function buildChat(deps: Deps, turns: Turns) {
  const real = (project: string) => deps.runTurn !== undefined && deps.seeders.has(project);
  return {
    // One call of the coordinator; undefined for any other tool.
    call: (log: ChatLog, body: Readonly<Record<string, unknown>>) =>
      deps.build && buildCall(log, body, deps.build),
    // The author starts the build of a finished plan: its coordinator's first turn begins.
    start(log: ChatLog, of: string) {
      const building = buildingOf(planningOf(log.events), of);
      if (!building)
        throw new Error(
          "This plan is not approved yet, so there is nothing to build. Approve the plan first.",
        );
      if (!real(log.project))
        throw new Error(
          "The coordinator does not run here, because this prototype was started without a real session. Start the prototype with a real session to build.",
        );
      const at = threadOf(log, building.thread);
      at.put({ kind: "call", by: "person", tool: "build-begin", of });
      turns.start(at, "");
      return Promise.resolve({});
    },
    // A turn of the coordinator starts where the last event of a project woke it.
    wake(log: ChatLog) {
      const of = real(log.project) ? wokenBy(log.events) : null;
      if (of !== null) turns.start(threadOf(log, buildThread(of)), "");
    },
  };
}
