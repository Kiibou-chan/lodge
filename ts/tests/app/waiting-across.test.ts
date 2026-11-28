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
const DRAFT =
  "---\nkind: decision\ntitle: Delete old transcripts\nscope: process\ndecided_by: author\n---\n\nThey go.\n";

function withThreads(store: MemoryStore, ...threads: ReturnType<typeof thread>[]): MemoryStore {
  for (const [path, text] of filesOf(...threads)) store.files.set(path, text);
  store.published = new Map(store.files);
  return store;
}
async function stores() {
  const alpha = new MemoryStore([AREA, ENTRY, FIRST, NARROWING]);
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
const other = new Map([["bea", Role.OWNER]]);
async function listed() {
  const all = await stores();
  return waitingAcross(
    projectsOver(
      new Map([
        ["alpha", owner],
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
    question: "Whole or summarised?",
    options: [],
    about: { id: ENTRY.id, title: "Transcripts are kept" },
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
    question: "Delete old transcripts",
    options: [],
    about: null,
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
