import { expect, test } from "bun:test";
import { type Problem, parseThread, threadPath, workItemKind, writeThread } from "#core";
import { thread } from "./builders.ts";

const TASK = "k-aaaaaa",
  ARTEFACT = "a-bbbbbb";

test("work_item_kinds_are_read_off_the_prefix", () => {
  expect([TASK, ARTEFACT, "r-cccccc"].map(workItemKind)).toEqual(["task", "artefact", "session"]);
  expect(
    ["s-aaaaaa", "d-aaaaaa", "q-aaaaaa", "t-aaaaaa", "k-aaaaa", "K-aaaaaa", "k-aaaaai"].map(
      workItemKind,
    ),
  ).toEqual([null, null, null, null, null, null, null]);
});

test.each([[TASK], [ARTEFACT]])("a_work_item_thread_round_trips %s", (about) => {
  const t = thread({ about });
  const text = writeThread(t, undefined, "work items");
  expect(parseThread(threadPath(t.id), text, undefined, "work items")).toEqual(t);
});

test("a_record_subject_is_refused_on_a_work_item_thread", () => {
  const text = writeThread(thread({ about: "s-aaaaaa" }));
  const parsed = parseThread("work thread", text, undefined, "work items") as Problem;
  expect(parsed.kind).toBe("problem");
  expect(parsed.message).toContain("about must name a task, an artefact, or a session");
  expect(() => writeThread(thread({ about: "s-aaaaaa" }), undefined, "work items")).toThrow(
    "about must name a task, an artefact, or a session",
  );
});

test("a_work_item_subject_is_still_refused_on_a_record_thread", () => {
  expect(() => writeThread(thread({ about: TASK }))).toThrow(
    "about must name a decision or a specification entry",
  );
});
