import { expect, test } from "bun:test";
import { type Projects, Role, WaitingKind, waitingAcross } from "#app";
import { Raises } from "#core";
import { at, decision, filesOf, message, thread } from "../core/builders.ts";
import { MemoryStore } from "./fakes.ts";
import { AREA, ENTRY, FIRST, wired } from "./support.ts";

const NARROWING = decision({
  id: "d-bbbbbb",
  title: "Keep transcripts for a year",
  date: at(1),
  narrows: [FIRST.id],
});
const ASKED = thread({
  id: "q-aaaaaa",
  about: ENTRY.id,
  raises: Raises.QUESTION,
  messages: [message({ by: "coordinator", when: at(3), text: "Whole or summarised?" })],
});
const ANSWERED = thread({
  id: "q-bbbbbb",
  about: ENTRY.id,
  messages: [
    message({ by: "coordinator", when: at(2), text: "Why?" }),
    message({ by: "author", when: "2026-10-28 10:04", where: "chat", text: "Because." }),
  ],
});
const BEAS = decision({
  id: "d-cccccc",
  title: "Keep logs",
  decidedBy: "bea",
  quote: { text: "Keep logs.", where: "chat", when: "2026-10-28 10:00" },
  date: at(0),
});
const NARROWING_BEAS = decision({
  id: "d-dddddd",
  title: "Keep logs for a week",
  date: at(2),
  narrows: [BEAS.id],
});
const DRAFT =
  "---\nkind: decision\ntitle: Delete old transcripts\nscope: process\ndecided_by: author\n---\n\nThey go.\n";

function withThreads(store: MemoryStore, ...threads: ReturnType<typeof thread>[]): MemoryStore {
  for (const [path, text] of filesOf(...threads)) store.files.set(path, text);
  store.published = new Map(store.files);
  return store;
}
async function stores() {
  const alpha = new MemoryStore([AREA, ENTRY, FIRST, NARROWING, BEAS, NARROWING_BEAS], {
    people: new Set(["author", "bea"]),
  });
  await alpha.hold({
    kind: "add",
    person: "author",
    by: "agent builder",
    drafts: [["d.md", DRAFT]],
    attachments: [],
    importing: false,
    message: "add",
  });
  await alpha.hold({
    kind: "add",
    person: "bea",
    by: "agent",
    drafts: [["d.md", DRAFT]],
    attachments: [],
    importing: false,
    message: "add",
  });
  const beta = withThreads(new MemoryStore([AREA, ENTRY, FIRST]), ASKED, ANSWERED);
  await beta.hold({
    kind: "message",
    person: "author",
    by: "agent",
    operation: "reply",
    ref: ASKED.id,
    raises: null,
    text: "Whole.",
    where: "chat",
    when: "2026-10-28 11:00",
  });
  const gamma = withThreads(new MemoryStore([AREA, ENTRY, FIRST, NARROWING]), ASKED);
  return new Map([
    ["alpha", alpha],
    ["beta", beta],
    ["gamma", gamma],
  ]);
}
function projectsOver(members: ReadonlyMap<string, ReadonlyMap<string, Role>>) {
  const projects: Pick<Projects, "names" | "members"> = {
    names: async () => [...members.keys()],
    members: async (project) => members.get(project) ?? new Map(),
  };
  return projects;
}
const owner = new Map([["author", Role.OWNER]]);
const both = new Map([
  ["author", Role.OWNER],
  ["bea", Role.OWNER],
]);
const other = new Map([["bea", Role.OWNER]]);
async function listed() {
  const all = await stores();
  return waitingAcross(
    projectsOver(
      new Map([
        ["alpha", both],
        ["beta", owner],
        ["gamma", other],
      ]),
    ),
    async (project) => wired(all.get(project) as MemoryStore),
    "author",
  );
}

test("waiting_across_lists_each_kind_oldest_first", async () => {
  const items = await listed();
  expect(items.map((i) => [i.project, i.kind])).toEqual([
    ["alpha", WaitingKind.CONFIRM],
    ["beta", WaitingKind.THREAD],
    ["alpha", WaitingKind.HELD],
    ["beta", WaitingKind.HELD],
  ]);
});
test("waiting_across_leaves_out_projects_the_person_is_not_a_member_of", async () => {
  expect((await listed()).filter((i) => i.project === "gamma")).toEqual([]);
});
test("waiting_across_leaves_out_holds_for_others_and_threads_for_agents", async () => {
  const items = await listed();
  expect(items.filter((i) => i.kind === WaitingKind.HELD)).toHaveLength(2);
  expect(items.some((i) => i.kind === WaitingKind.THREAD && i.thread === ANSWERED.id)).toBe(false);
});
test("waiting_across_items_carry_enough_to_answer", async () => {
  const [confirm, asked, add, reply] = await listed();
  expect(confirm).toEqual({
    project: "alpha",
    kind: WaitingKind.CONFIRM,
    decision: NARROWING.id,
    question: "Keep transcripts for a year",
    options: [],
    about: { id: NARROWING.id, title: "Keep transcripts for a year" },
    task: null,
    by: "coordinator",
    at: at(1),
    answers: [
      { operation: "confirm", fields: { project: "alpha", ids: [NARROWING.id] }, needs: ["words"] },
    ],
  });
  expect(asked).toEqual({
    project: "beta",
    kind: WaitingKind.THREAD,
    thread: ASKED.id,
    session: null,
    question: "Whole or summarised?",
    options: [],
    about: { id: ENTRY.id, title: "Transcripts are kept" },
    task: null,
    by: "coordinator",
    at: at(3),
    answers: [
      {
        operation: "reply",
        fields: { project: "beta", thread: ASKED.id },
        needs: ["by", "text", "where"],
      },
    ],
  });
  expect(add).toEqual({
    project: "alpha",
    kind: WaitingKind.HELD,
    held: 1,
    state: "open",
    question: "Delete old transcripts",
    options: [],
    about: null,
    task: null,
    by: "agent builder",
    at: "2026-10-29T09:30:00+01:00",
    answers: [
      { operation: "approve", fields: { project: "alpha", seq: 1 }, needs: [] },
      { operation: "decline", fields: { project: "alpha", seq: 1 }, needs: ["reason"] },
    ],
  });
  expect(reply).toMatchObject({
    project: "beta",
    kind: WaitingKind.HELD,
    question: "Whole.",
    about: { id: ENTRY.id, title: "Transcripts are kept" },
    by: "agent",
  });
});
test("waiting_across_leaves_out_a_decision_waiting_on_another_person", async () => {
  const items = await listed();
  expect(
    items.some((i) => i.kind === WaitingKind.CONFIRM && i.decision === NARROWING_BEAS.id),
  ).toBe(false);
  expect(items.filter((i) => i.kind === WaitingKind.CONFIRM)).toHaveLength(1);
});

test("a_task_at_a_go_step_waits_for_the_owner_when_unassigned", async () => {
  const { withSteps } = await import("#app");
  const { movesWorld } = await import("./moves-world.ts");
  const w = await movesWorld();
  try {
    const source = withSteps({ waitingFor: async () => [] }, w.deps);
    const items = await source.waitingFor("storage", "author");
    expect(items).toContainEqual(
      expect.objectContaining({
        kind: "go",
        task: { id: "k-child0", title: "Draw the page", step: "build" },
        answers: [
          { operation: "go", fields: { project: "storage", task: "k-child0" }, needs: [] },
          {
            operation: "back",
            fields: { project: "storage", task: "k-child0" },
            needs: ["reason"],
          },
        ],
      }),
    );
    expect(await source.waitingFor("storage", "outsider")).toEqual([]);
  } finally {
    await w.database.close();
  }
});

test("a_childs_start_item_waits_until_its_parent_reaches_children_done", async () => {
  const { withStarts } = await import("#app");
  const { movesWorld, AUTHOR } = await import("./moves-world.ts");
  const { moveOf } = await import("../store/workflow-support.ts");
  const w = await movesWorld();
  try {
    const item = {
      id: "21",
      kind: "start" as const,
      task: "k-child0",
      agent: "codex" as const,
      starter: "person",
      root: "k-child0",
      session: null,
      reason: "no-runner" as const,
      person: "author",
      at: "2026-11-28T09:30:00+01:00",
      step: "build",
      role: "builder",
    };
    const source = withStarts(
      { waitingFor: async () => [] },
      { open: async () => [item] },
      w.tasks,
      w.deps,
    );
    await w.positions.move("storage", AUTHOR, moveOf("k-parent", "children", "sign"), null, null);
    expect(await source.waitingFor("storage", "author")).toEqual([]);
    await w.positions.move("storage", AUTHOR, moveOf("k-parent", "sign", "children"), null, null);
    const items = await source.waitingFor("storage", "author");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "start", step: "build", task: { step: "build" } });
    expect(items[0]?.question).toContain("build");
    expect(items[0]?.answers).toContainEqual({
      operation: "start-accept",
      fields: { project: "storage", item: "21" },
      needs: ["seen"],
    });
  } finally {
    await w.database.close();
  }
});
