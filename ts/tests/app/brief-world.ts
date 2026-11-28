import { type Actor, agent, Lodge, person, type RunChange, type RunStart } from "#app";
import { coreSettings, Raises, Scope, type TaskChange, TaskKind } from "#core";
import { at, decision } from "../core/builders.ts";
import { MemoryArtefacts } from "./artefact-fakes.ts";
import { CountingIds, FixedClock, MemoryStore } from "./fakes.ts";
import { MemoryRuns } from "./run-fakes.ts";
import { MemoryTasks } from "./task-fakes.ts";

// A made-up plan with a child, another task, artefacts, sessions, decisions, and threads.
export const PLAN = "k-aaaaaa",
  CHILD = "k-bbbbbb",
  OTHER = "k-cccccc";
export const ADA = person("ada");
const created = (id: string, title: string, more: Partial<TaskChange> = {}): TaskChange =>
  ({
    change: "created",
    id,
    title,
    text: "",
    kind: TaskKind.TASK,
    parent: null,
    assignee: null,
    step: "",
    builtFrom: null,
    ...more,
  }) as TaskChange;
const started = (id: string, task: string): RunStart => ({
  change: "started",
  id,
  task,
  agent: "claude-code",
  token: `t-${id.slice(2)}`,
});
const credential = (session: string, task: string) => ({
  token: {
    id: `t-${session.slice(2)}`,
    project: "work",
    role: null,
    label: `session ${session} on ${task}`,
    issued: "2026-10-29T09:30:00+01:00",
    revoked: null,
    session: { id: session, task },
    mintedBy: null,
  },
  hash: "hash",
});
const bytes = (n: number) => new Uint8Array(n).fill(65);

export async function world(
  tweak: { title?: string; text?: string; step?: string; name?: string } = {},
) {
  const tasks = new MemoryTasks(),
    runs = new MemoryRuns(),
    artefacts = new MemoryArtefacts();
  await tasks.change(
    "work",
    ADA,
    created(PLAN, tweak.title ?? "Port the reader", {
      kind: TaskKind.PLAN,
      text: tweak.text ?? "Read the old format first.\nThen the new one.\n",
      assignee: "ada",
      step: tweak.step ?? "Write the parser",
    }),
  );
  await tasks.change("work", ADA, created(CHILD, "Draw the parser", { parent: PLAN }));
  await tasks.change("work", ADA, { change: "done", id: CHILD });
  await tasks.change("work", ADA, created(OTHER, "Another task"));
  const upload = (id: string, task: string, name: string, kind: "mock" | "report", n: number) =>
    artefacts.upload("work", agent("builder"), {
      id,
      task,
      name,
      kind,
      mediaType: "text/plain",
      bytes: bytes(n),
      review: null,
    });
  await upload("a-aaaaaa", PLAN, tweak.name ?? "mock.html", "mock", 5);
  await upload("a-aaaaaa", PLAN, tweak.name ?? "mock.html", "mock", 12);
  await upload("a-bbbbbb", PLAN, "notes.md", "report", 4);
  await upload("a-cccccc", OTHER, "elsewhere.md", "report", 3);
  await runs.start("work", ADA, started("r-aaaaaa", PLAN), credential("r-aaaaaa", PLAN));
  await runs.start("work", ADA, started("r-bbbbbb", OTHER), credential("r-bbbbbb", OTHER));
  const session = agent(null, { id: "r-aaaaaa", task: PLAN });
  const report = (change: RunChange) => runs.change("work", session, change);
  await report({
    change: "steps",
    id: "r-aaaaaa",
    steps: [
      { state: "done", text: "Read the format" },
      { state: "doing", text: "Write the parser" },
    ],
  });
  await report({ change: "status", id: "r-aaaaaa", status: "Drafting the parser" });
  const store = new MemoryStore(
    [
      decision({
        id: "d-aaaaaa",
        title: "Use a hand-written parser",
        scope: Scope.PROCESS,
        statement: "The reader parses by hand.",
        workItem: PLAN,
        date: at(0),
      }),
      decision({
        id: "d-bbbbbb",
        title: "Use a generated parser",
        scope: Scope.PROCESS,
        statement: "The reader uses a generated parser.",
        replaces: ["d-aaaaaa"],
        workItem: PLAN,
        date: at(1),
      }),
      decision({
        id: "d-cccccc",
        title: "Name the plan file",
        scope: Scope.PROCESS,
        workItem: `docs/plans/${PLAN}.md`,
        date: at(2),
      }),
      decision({ id: "d-dddddd", title: "Elsewhere", scope: Scope.PROCESS, workItem: OTHER }),
    ],
    { people: new Set(["ada"]) },
  );
  store.workItems = new Map([
    [PLAN, "Port the reader"],
    [OTHER, "Another task"],
    ["a-aaaaaa", "mock.html"],
    ["r-aaaaaa", "claude-code on k-aaaaaa"],
    ["r-bbbbbb", "claude-code on k-cccccc"],
  ]);
  const clock = new FixedClock(),
    ids = new CountingIds();
  const as = (actor: Actor) => new Lodge(store, clock, ids, coreSettings(), actor);
  const coordinator = as(agent("coordinator"));
  const asked = await coordinator.ask(PLAN, Raises.QUESTION, "coordinator", "Which parser?");
  await as(ADA).reply(asked.ids[0] ?? "", "ada", "The generated one.", { where: "chat" });
  const closed = await coordinator.ask(PLAN, Raises.DOUBT, "coordinator", "Settled?");
  await coordinator.close(closed.ids[0] ?? "", "coordinator", { text: "Yes." });
  await as(agent("reviewer")).ask("a-aaaaaa", Raises.QUESTION, "reviewer", "Is it final?");
  await coordinator.ask(OTHER, Raises.DOUBT, "coordinator", "Not this one.");
  await coordinator.ask("r-aaaaaa", Raises.QUESTION, "coordinator", "Still on the parser?");
  await coordinator.ask("r-bbbbbb", Raises.QUESTION, "coordinator", "Not this session.");
  const ports = { tasks, runs, artefacts, store };
  return { ports, tasks, session };
}
