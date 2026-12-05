import { describe, expect, test } from "bun:test";
import { buildView, type Seen } from "../../server/builds/view.ts";
import { at, checkpoint, run } from "./fixtures.ts";

const first = checkpoint("", ["sort.test.ts"]).point;
const second = { ...first, id: "c2", round: 2, answers: { f1: "Added a mixed shelf." } };
const seen: Seen = {
  run,
  step: { id: "row", name: "Sort seeds", plan: "Seed shelf" },
  began: at,
  ended: { at, outcome: "built", text: "Sorted.", branch: null },
  stopped: false,
  doing: null,
  shape: ["seeds.ts"],
  lines: new Map([["seeds.ts", 12]]),
  starts: null,
  running: null,
  hers: (area) => area === "Labels",
  records: [],
  rules: [],
  earlierTests: [],
  entries: [
    { at, kind: "write", path: "seeds.ts" },
    first,
    {
      at,
      kind: "check",
      checkpoint: first.id,
      check: "tests-judged",
      outcome: "found",
      read: "tests",
      found: [{ id: "fixed", text: "Try a mixed shelf." }],
    },
    second,
    {
      at,
      kind: "check",
      checkpoint: second.id,
      check: "tests-judged",
      outcome: "found",
      read: "tests",
      found: [{ id: "f1", text: "The mixed shelf must include peas." }],
      cost: { tokens: 10, dollars: null },
    },
    {
      at,
      kind: "choice",
      id: "k1",
      area: "Labels",
      text: "Use large labels.",
      why: "Readable.",
      dropped: [],
    },
    { at, kind: "cost", cost: { tokens: 30, dollars: null } },
  ],
};

describe("build view", () => {
  test("shows only the current finding and the author's choice after the build ends", () => {
    expect(buildView({ ...seen, ended: null }).waiting).toEqual([]);
    const built = buildView(seen);
    expect(built.waiting).toMatchObject([
      { id: "f1", answer: "Added a mixed shelf." },
      { id: "k1", kind: "choice" },
    ]);
    expect(
      buildView({
        ...seen,
        entries: [...seen.entries, { at, kind: "kept", item: "f1" }],
      }).waiting.map((item) => item.id),
    ).toEqual(["k1"]);
  });

  test("folds changes and computes judging's share of the tokens", () => {
    const built = buildView(seen);
    expect(built.changes).toEqual([
      { path: "seeds.ts", lines: 12, against: "shape" },
      { path: "sort.test.ts", lines: null, against: "test" },
    ]);
    expect(built.judging).toBe(0.25);
  });
});

test("marks an outside write as outside even when its filename looks like a test", () => {
  const path = "/neighbour/tests/sort.test.ts";
  const built = buildView({ ...seen, entries: [{ at, kind: "write", path }] });
  expect(built.changes).toEqual([{ path, lines: null, against: "outside" }]);
});
