// A project's building as git keeps it, read from the chat's whole list, taken-back events too:
// the commits of a kept run are hidden from the plans but still on a branch of their own.
import type { GitLanes, KeptLane, Lane, LaneCommit, LaneMerge } from "../../shared/gitLanes.ts";
import { isCall } from "../../shared/planCalls.ts";
import { type TakenBack, takenBackIn } from "../../shared/takeback.ts";
import { standing } from "../chats/standing.ts";
import type { ChatEvent } from "../chats/types.ts";

interface Growing {
  part: string;
  branch: string;
  commits: LaneCommit[];
  merges: LaneMerge[];
  kept: Map<string, KeptLane>;
}

// The names of parts and rows from every event that named them, taken back or not.
function namesIn(events: readonly ChatEvent[]) {
  const names = new Map<string, string>();
  const partOf = new Map<string, string>();
  for (const event of events) {
    if (event.kind !== "call") continue;
    if (event.tool === "part") names.set(event.id, event.name);
    else if (event.tool === "part-edit" && event.name !== undefined)
      names.set(event.part, event.name);
    else if (event.tool === "step") {
      names.set(event.id, event.name);
      partOf.set(event.id, event.part);
    } else if (event.tool === "step-edit" && event.name !== undefined)
      names.set(event.step, event.name);
  }
  return { names, partOf };
}

export function lanesOf(events: readonly ChatEvent[]): GitLanes {
  const { runs } = takenBackIn(events);
  const { names, partOf } = namesIn(events);
  // The kept run each hidden event belongs to; a discarded run's events are gone from git.
  const hiddenBy = new Map<string, TakenBack | null>();
  for (const run of runs.values())
    if (run.state !== "back")
      for (const id of run.events) hiddenBy.set(id, run.state === "kept" ? run : null);
  const lanes = new Map<string, Growing>();
  const laneOf = (part: string, branch: string) => {
    const lane: Growing = lanes.get(part) ?? {
      part,
      branch,
      commits: [],
      merges: [],
      kept: new Map(),
    };
    lanes.set(part, lane);
    return lane;
  };
  // The commits a kept run hid, by run, until the taking back says where the run forks.
  const hiddenCommits = new Map<string, { part: string; commitOf: LaneCommit }[]>();
  let order = 0;
  for (const event of events) {
    if (isCall(event, "built")) {
      const { commit, branch } = event;
      const part = partOf.get(event.step);
      if (commit === undefined || branch === undefined || part === undefined) continue;
      const commitOf: LaneCommit = {
        order: order++,
        step: event.step,
        name: names.get(event.step) ?? event.step,
        commit,
        at: event.at,
      };
      const lane = laneOf(part, branch);
      const run = hiddenBy.get(event.id);
      if (run === undefined) lane.commits.push(commitOf);
      else if (run !== null)
        hiddenCommits.set(run.id, [...(hiddenCommits.get(run.id) ?? []), { part, commitOf }]);
    } else if (isCall(event, "merge") && !hiddenBy.has(event.id)) {
      const { outcome, text, files } = event;
      const merge = { order: order++, at: event.at, outcome, text, files };
      laneOf(event.part, event.branch).merges.push(merge);
    } else if (isCall(event, "take-back") && runs.get(event.id)?.state === "kept") {
      // Where the kept run forks: after the lane's commits up to the one it was set back to.
      for (const back of event.branches) {
        if (back.ref === null) continue;
        const lane = laneOf(back.part, back.branch);
        const at = lane.commits.findIndex((each) => each.commit === back.to);
        lane.kept.set(event.id, {
          run: event.id,
          order,
          at: event.at,
          text: event.text,
          after: at + 1,
          commits: (hiddenCommits.get(event.id) ?? [])
            .filter((each) => each.part === back.part)
            .map((each) => each.commitOf),
        });
      }
      order += 1;
    }
  }
  return { lanes: finished(events, lanes, names), length: order };
}

// The lanes in the roadmap's order, each with what is not merged yet.
function finished(
  events: readonly ChatEvent[],
  lanes: ReadonlyMap<string, Growing>,
  names: ReadonlyMap<string, string>,
): readonly Lane[] {
  const order = standing({ events }).parts.map((part) => part.id);
  const rank = (part: string) => (order.includes(part) ? order.indexOf(part) : order.length);
  return [...lanes.values()]
    .filter((lane) => lane.commits.length + lane.merges.length + lane.kept.size > 0)
    .sort((a, b) => rank(a.part) - rank(b.part))
    .map((lane) => {
      const merged = lane.merges.findLast((each) => each.outcome === "merged")?.order ?? -1;
      return {
        part: lane.part,
        name: names.get(lane.part) ?? lane.part,
        branch: lane.branch,
        commits: lane.commits,
        merges: lane.merges,
        kept: [...lane.kept.values()].filter((run) => run.commits.length > 0),
        unmerged: lane.commits.filter((each) => each.order > merged).length,
        stopped: (lane.merges.at(-1)?.outcome ?? "merged") !== "merged",
      };
    });
}
