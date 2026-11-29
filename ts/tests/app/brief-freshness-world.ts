import { launchable, ProjectTasks, person, taskBrief } from "#app";
import type { Workflow } from "#core";
import {
  lastEventOf,
  placeOnCreate,
  SqliteArtefacts,
  SqliteClaims,
  SqlitePositions,
  SqliteRuns,
  SqliteSettings,
  SqliteTasks,
  SqliteWorkflows,
} from "#store";
import { setup } from "../store/support.ts";

export const PROJECT = "storage",
  TASK = "k-aaaaaa",
  PARENT = "k-bbbbbb";
export const AUTHOR = person("author");
export const FLOW: Workflow = {
  kind: "task",
  start: { mayStartRoles: {}, maxDepth: 2, maxLive: 4 },
  steps: ["build", "review"].map((name, i) => ({
    name,
    acts: { kind: "agent", role: "builder" },
    movesOn: { kind: "next" },
    reviews: 1,
    starts: "hand",
    runsOn: "any-runner",
    takes: ["mock"],
    gives: [],
    onFail: null,
    onPass: i === 0 ? "review" : "done",
    checklist: [{ item: "committed", check: "commit" }],
    requires: "reported",
  })),
};
export async function world() {
  const c = await setup();
  const workflows = new SqliteWorkflows(c.database, c.clock);
  const positions = new SqlitePositions(c.database, c.clock);
  const claims = new SqliteClaims(c.database, c.clock);
  const settings = new SqliteSettings(c.database, c.clock);
  await workflows.set(PROJECT, AUTHOR, "synthetic", FLOW, {}, null);
  const tasks = new SqliteTasks(c.database, c.clock, async () => false, placeOnCreate(c.clock));
  for (const id of [PARENT, TASK])
    await tasks.change(PROJECT, AUTHOR, {
      change: "created",
      id,
      title: "Draw a page",
      text: "",
      kind: id === PARENT ? "plan" : "task",
      parent: id === TASK ? PARENT : null,
      assignee: "author",
      step: "",
      builtFrom: null,
    });
  const ports = {
    tasks,
    clock: c.clock,
    store: c.store,
    artefacts: new SqliteArtefacts(c.database, c.clock),
    runs: new SqliteRuns(c.database, c.clock),
    workflow: { workflows, positions, claims, settings },
  };
  const lastEvent = lastEventOf(c.database);
  return {
    ...c,
    ports,
    lastEvent,
    brief: () => taskBrief(ports, PROJECT, AUTHOR, TASK),
    launch: (seen: number) =>
      launchable(
        {
          tasks: () =>
            new ProjectTasks(tasks, { entropy: () => new Uint8Array(6) }, PROJECT, AUTHOR),
          lastEvent,
        },
        PROJECT,
        TASK,
        seen,
      ),
    move: () =>
      positions.move(
        PROJECT,
        AUTHOR,
        {
          task: TASK,
          from: "build",
          to: "review",
          entry: 0,
          basis: "reported",
          by: "",
          reason: null,
          skipped: [],
          relayed: null,
          claims: [],
          rests: [],
          reverses: null,
          at: "",
        },
        null,
        null,
      ),
  };
}
export type World = Awaited<ReturnType<typeof world>>;
export const refused = {
  kind: "refused" as const,
  why: `${TASK} changed after you read it; read it again`,
};
