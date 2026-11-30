import { type Actor, agent, type OnlineMachine, type Placement, startRules } from "#app";
import type { AgentKind, Task } from "#core";
import { MemoryPlacements, MemoryStartsSettings } from "./placement-fakes.ts";

// A project "work" with ada's laptop online and the session SESSION placed on ROOT, which created
// CHILD; GRANDCHILD was created by another session.
export const ROOT = "k-r00t00",
  CHILD = "k-k1d000",
  GRANDCHILD = "k-grand0",
  OTHER = "k-0ther0";
export const SESSION = "r-r00t00";
export function task(id: string, parent: string | null, assignee: string | null = "ada"): Task {
  return {
    id,
    title: "Draw the page",
    text: "",
    kind: "task",
    parent,
    assignee,
    step: "",
    state: "open",
    builtFrom: null,
    created: "2026-10-29T09:30:00+01:00",
    by: "ada",
    stepSet: null,
    markedDone: null,
    reopened: null,
    branch: null,
  };
}
export function placement(fields: Partial<Placement> & { session: string }): Placement {
  return {
    task: ROOT,
    machine: "m-laptop",
    kind: "claude-code",
    mode: "default",
    cloud: null,
    thread: `q-${fields.session.slice(2)}`,
    relayed: 0,
    starter: "person",
    parent: null,
    root: ROOT,
    depth: 0,
    ...fields,
  };
}
export function machine(id: string, agents: OnlineMachine["agents"]): OnlineMachine {
  return { id, person: "ada", label: id, live: 0, agents };
}
export const LAPTOP = machine("m-laptop", {
  "claude-code": "default",
  codex: "read-only",
  cloud: "",
});
export async function world(own: Partial<Placement> = {}) {
  const placements = new MemoryPlacements();
  const starts = new MemoryStartsSettings();
  const creators = new Map<string, string | null>([
    [CHILD, SESSION],
    [GRANDCHILD, "r-k1d000"],
  ]);
  let online: readonly OnlineMachine[] = [LAPTOP];
  await placements.place("work", placement({ session: SESSION, ...own }));
  const rules = startRules(
    {
      placements,
      starts,
      tasks: { creator: async (_project, id) => creators.get(id) ?? null },
      online: (who) => online.filter((m) => m.person === who),
    },
    "work",
  );
  return {
    placements,
    starts,
    rules,
    goOnline: (machines: readonly OnlineMachine[]) => {
      online = machines;
    },
  };
}
const session: Actor = agent("builder", { id: SESSION, task: ROOT });
export const start = (
  w: Awaited<ReturnType<typeof world>>,
  on: Task,
  kind: AgentKind,
  as = session,
) => w.rules(as, on, kind);
