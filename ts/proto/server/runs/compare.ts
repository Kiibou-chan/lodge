// The builds of one step beside each other, read from every event of the chat, taken back or
// not, with the build journal's checks and the runs' costs, and git's diff between two of them.
import type { BuildEntry } from "../../shared/build.ts";
import { isCall } from "../../shared/planCalls.ts";
import type { BuildRun, Came, CheckFound, Compared } from "../../shared/runCompare.ts";
import { type RunsRead, sumOf } from "../../shared/runCosts.ts";
import { takenBackIn } from "../../shared/takeback.ts";
import { diffBetween } from "../builds/git.ts";
import type { BuildJournal } from "../builds/journal.ts";
import type { ChatEvent } from "../chats/types.ts";
import { placesOf } from "./derive.ts";

interface Deps {
  readonly events: (project: string) => readonly ChatEvent[];
  readonly journal: BuildJournal;
  readonly folder: (project: string) => string | undefined;
  readonly read: (project: string, only: { readonly step: string }) => Promise<RunsRead>;
}
type Build = Extract<ChatEvent, { tool: "build" }>;

// The checks of a build's last checkpoint, and how many findings all its checkpoints had.
function checksOf(entries: readonly BuildEntry[]) {
  const checks = entries.filter((entry) => entry.kind === "check");
  const last = entries.findLast((entry) => entry.kind === "checkpoint");
  const found: CheckFound[] = checks
    .filter((entry) => last?.kind === "checkpoint" && entry.checkpoint === last.id)
    .map(({ check, outcome, found }) => ({ check, outcome, found: found.map((f) => f.text) }));
  return { checks: found, findings: checks.reduce((sum, entry) => sum + entry.found.length, 0) };
}

// How each build of a step came about, from what happened since the build before it.
function cameOf(events: readonly ChatEvent[], builds: readonly Build[], at: number): Came {
  const before = builds[at - 1];
  if (!before) return { kind: "first" };
  const between = events.slice(events.indexOf(before) + 1, events.indexOf(builds[at] as Build));
  const back = between.findLast(
    (event) => isCall(event, "build-back") && event.step === before.step,
  );
  return back && isCall(back, "build-back")
    ? { kind: "sent-back", text: back.text }
    : { kind: "again" };
}

export function compareDesk(deps: Deps) {
  const buildsOf = async (project: string, step: string): Promise<readonly BuildRun[]> => {
    const events = deps.events(project);
    await deps.journal.load(project);
    const { runs: spent } = await deps.read(project, { step });
    const taken = [...takenBackIn(events).runs.values()];
    const builds = events.filter(
      (event): event is Build => isCall(event, "build") && event.step === step,
    );
    return builds.map((build, at) => {
      const from = events.indexOf(build);
      const end = events
        .slice(from + 1)
        .find(
          (event) =>
            (isCall(event, "built") || isCall(event, "build-stop") || isCall(event, "build")) &&
            event.step === step,
        );
      const built = end && isCall(end, "built") ? end : null;
      const outcome =
        built?.outcome ?? (end === undefined && at === builds.length - 1 ? "running" : "stopped");
      const back = taken.find((run) => run.events.includes(build.id));
      return {
        run: build.id,
        at: build.at,
        came: cameOf(events, builds, at),
        ran: build.ran ?? null,
        outcome,
        cost: sumOf(spent.filter((run) => run.build === build.id)),
        commit: built?.commit ?? null,
        files: built?.files ?? [],
        ...checksOf(deps.journal.of(project, build.id)),
        takenBack: back === undefined || back.state === "back" ? null : back.state,
      };
    });
  };
  const compared = async (project: string, step: string, a: unknown, b: unknown) => {
    const builds = await buildsOf(project, step);
    const pick = (asked: unknown, or: BuildRun | undefined) =>
      builds.find((each) => each.run === asked) ?? or;
    const [first, second] = [pick(a, builds.at(-2)), pick(b, builds.at(-1))];
    const folder = deps.folder(project);
    const files = [...new Set([...(first?.files ?? []), ...(second?.files ?? [])])];
    const diff =
      folder && first?.commit && second?.commit && first !== second
        ? await diffBetween(folder, first.commit, second.commit, files)
        : null;
    const places = placesOf(deps.events(project));
    const plan = places.above(step);
    return {
      step: {
        id: step,
        name: places.names.get(step) ?? step,
        plan: plan === null ? null : (places.names.get(plan) ?? null),
      },
      builds,
      a: first?.run ?? null,
      b: second?.run ?? null,
      diff,
    };
  };
  return {
    answer(
      operation: string,
      body: Readonly<Record<string, unknown>>,
    ): Promise<Compared> | undefined {
      if (operation !== "runs-compare") return undefined;
      return compared(String(body["project"]), String(body["step"]), body["a"], body["b"]);
    },
  };
}
