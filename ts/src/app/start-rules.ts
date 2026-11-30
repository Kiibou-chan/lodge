import { type AgentKind, MAX_DEPTH, MAX_LIVE_PER_ROOT, modeRank, type Task } from "#core";
import type { Placement, Placements } from "./placements.ts";
import type { Actor } from "./ports.ts";
import type { OnlineMachine } from "./runner-hub.ts";
import { ownTask } from "./session-rules.ts";
import type { Tasks } from "./tasks.ts";

export { MAX_LIVE_PER_ROOT };
export const MAX_TOTAL_PER_ROOT = 10;
export type StartsSetting = "at-once" | "held";
export interface StartsSettings {
  // "at-once" when never set; "held" for any stored value but "at-once".
  get(project: string): Promise<StartsSetting>;
  // Event run-starts-setting, by actor.
  set(project: string, value: StartsSetting, actor: Actor): Promise<void>;
}
export interface StartContext {
  readonly placements: Placements;
  readonly tasks: Pick<Tasks, "creator">;
  readonly starts: StartsSettings;
  readonly online: (person: string) => readonly OnlineMachine[];
}
export type StartVerdict =
  | {
      readonly kind: "allowed";
      readonly starter: string;
      readonly parent: string | null;
      readonly root: string;
      readonly depth: number;
      // A session's own placement machine when online with the kind; else an online runner of
      // the assignee with the kind; null when none.
      readonly machine: string | null;
      // That runner's mode for the kind; "" for cloud or no runner.
      readonly mode: string;
      // A session's start, shown to the person as started.
      readonly flag: boolean;
      // Waits for the person.
      readonly hold: boolean;
    }
  | { readonly kind: "refused"; readonly why: string };
// Whether actor may launch a session of agent on task, where, and whether it waits for the person;
// only, when given, is the one machine it may run on.
export type MayStart = (
  actor: Actor,
  task: Task,
  agent: AgentKind,
  only?: string | null,
) => Promise<StartVerdict>;

function refused(why: string): StartVerdict {
  return { kind: "refused", why };
}
function runnerFor(
  machines: readonly OnlineMachine[],
  agent: AgentKind,
  prefer: string | null,
  only: string | null,
): { readonly machine: string | null; readonly mode: string } {
  const able = machines.filter(
    (m) => m.agents[agent] !== undefined && (only === null || m.id === only),
  );
  const chosen = able.find((m) => m.id === prefer) ?? able[0];
  return chosen
    ? { machine: chosen.id, mode: chosen.agents[agent] ?? "" }
    : { machine: null, mode: "" };
}
function atOnce(own: Placement, agent: AgentKind, machine: string | null, mode: string): boolean {
  if (agent === "cloud") return false;
  if (agent !== own.kind || machine !== own.machine) return false;
  const ownRank = modeRank(own.kind, own.mode),
    targetRank = modeRank(agent, mode);
  return ownRank !== null && targetRank !== null && targetRank <= ownRank;
}
// Step 4's fixed rule: the person starts anything at once; a live session lodge started starts
// sessions on its own task and the children it created, within the limits, at once only for its
// own kind in the same or a narrower mode on its own machine; a project token never.
export function startRules(context: StartContext, project: string): MayStart {
  return async (actor, task, agent, only = null) => {
    const machines = task.assignee === null ? [] : context.online(task.assignee);
    if (actor.kind === "person") {
      const { machine, mode } = runnerFor(machines, agent, null, only);
      const hold = actor.name !== task.assignee;
      const root = task.id;
      return {
        kind: "allowed",
        starter: "person",
        parent: null,
        root,
        depth: 0,
        machine,
        mode,
        flag: false,
        hold,
      };
    }
    if (actor.session === null) return refused("a project token starts no session");
    const { id } = actor.session;
    const own = await context.placements.ofSession(project, id);
    if (own === null || !own.live || own.task !== actor.session.task)
      return refused(`session ${id} is not a live session lodge started`);
    if (!ownTask(actor, task, await context.tasks.creator(project, task.id)))
      return refused(
        `session ${id} starts sessions only on ${own.task} and the tasks it created under it`,
      );
    if (own.depth >= MAX_DEPTH)
      return refused(`a session at depth ${MAX_DEPTH} starts no further sessions`);
    const chain = await context.placements.counts(project, id);
    if (chain.live >= MAX_LIVE_PER_ROOT)
      return refused(
        `the chain started by ${chain.top} already has ${MAX_LIVE_PER_ROOT} live sessions; stop one first`,
      );
    if (chain.total >= MAX_TOTAL_PER_ROOT)
      return refused(
        `${MAX_TOTAL_PER_ROOT} sessions were already started in the chain started by ${chain.top}`,
      );
    const { machine, mode } = runnerFor(machines, agent, own.machine, only);
    const setting = await context.starts.get(project);
    const hold = setting !== "at-once" || !atOnce(own, agent, machine, mode);
    return {
      kind: "allowed",
      starter: id,
      parent: id,
      root: own.root,
      depth: own.depth + 1,
      machine,
      mode,
      flag: true,
      hold,
    };
  };
}
