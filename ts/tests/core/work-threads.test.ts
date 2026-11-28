import { expect, test } from "bun:test";
import {
  checkState,
  isWorkItemId,
  load,
  type Problem,
  parseThread,
  type Thread,
  threadPath,
  tree,
  WORK_THREADS,
  writeThread,
} from "#core";
import { area, decision, entry, filesOf, thread } from "./builders.ts";

const TASK = "k-aaaaaa",
  ARTEFACT = "a-bbbbbb";

test("work_item_ids_are_tasks_and_artefacts", () => {
  expect([TASK, ARTEFACT].map(isWorkItemId)).toEqual([true, true]);
  expect(
    ["s-aaaaaa", "d-aaaaaa", "q-aaaaaa", "t-aaaaaa", "k-aaaaa", "K-aaaaaa"].map(isWorkItemId),
  ).toEqual([false, false, false, false, false, false]);
});

test("a_thread_about_a_work_item_lives_under_work_threads", () => {
  expect(WORK_THREADS).toBe("work/threads/");
  expect(threadPath("q-111111", TASK)).toBe("work/threads/q-111111.md");
  expect(threadPath("q-111111", ARTEFACT)).toBe("work/threads/q-111111.md");
  expect(threadPath("q-111111", "s-aaaaaa")).toBe("lodge/threads/q-111111.md");
  expect(threadPath("q-111111")).toBe("lodge/threads/q-111111.md");
});

test.each([[TASK], [ARTEFACT]])("a_work_item_thread_round_trips %s", (about) => {
  const t = thread({ about });
  const parsed = parseThread(threadPath(t.id, about), writeThread(t));
  expect(parsed).toEqual(t);
});

test("a_record_subject_under_work_threads_is_a_problem", () => {
  const t = thread({ about: "s-aaaaaa" });
  const parsed = parseThread(`${WORK_THREADS}${t.id}.md`, writeThread(t)) as Problem;
  expect(parsed.kind).toBe("problem");
  expect(parsed.message).toContain("about must name a task or an artefact");
});

test("a_work_item_subject_under_lodge_threads_is_a_problem", () => {
  const text = writeThread(thread({ about: TASK })),
    parsed = parseThread("lodge/threads/q-222222.md", text.replace(/^id: .*$/mu, "id: q-222222"));
  expect(parsed.kind).toBe("problem");
  expect((parsed as Problem).message).toContain(
    "about must name a decision or a specification entry",
  );
});

test("work_item_threads_load_and_pass_the_record_checks", () => {
  const records = filesOf(
    area({ name: "storage", order: ["s-aaaaaa"] }),
    entry({ id: "s-aaaaaa", area: "storage" }),
    decision({ id: "d-aaaaaa", changes: [{ entry: "s-aaaaaa", action: "create" }] }),
  );
  const work: Thread[] = [thread({ about: TASK }), thread({ about: ARTEFACT })];
  const files = new Map([
    ...records,
    ...work.map((t) => [threadPath(t.id, t.about), writeThread(t)] as const),
  ]);
  const s = load(tree({ rev: null, files }));
  expect(s.problems).toEqual([]);
  expect([...s.threads.values()].map((t) => t.about).sort()).toEqual([ARTEFACT, TASK]);
  const plain = load(tree({ rev: null, files: records }));
  expect(checkState(s).problems).toEqual(checkState(plain).problems);
});
