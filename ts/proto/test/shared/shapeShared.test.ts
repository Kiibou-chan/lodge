import { describe, expect, test } from "bun:test";
import type { PlanRead } from "../../shared/planCalls.ts";
import { planFindings } from "../../shared/planCheck.ts";
import { plansOf } from "../../shared/plans.ts";
import { shapeGraph } from "../../shared/shapeMap.ts";
import { sharedNames, signatureFindings } from "../../shared/shapeShared.ts";
import type { Signature } from "../../shared/shapeTypes.ts";
import { listedCall } from "./fixtures.ts";

const signature: Signature = { params: [{ name: "seed", type: { is: "named", name: "Seed" } }] };

// Two parts of a made-up seed shelf: "shelf" has two steps, and "bed" uses the shelf's list.
function plans(options: { signed: readonly string[]; accepted?: readonly string[] }) {
  const sig = (name: string) => (options.signed.includes(name) ? { signature } : {});
  const calls: readonly (readonly [string, PlanRead])[] = [
    ["shelf", { tool: "part", name: "Seed shelf", text: "Keep seeds." }],
    ["c1", { tool: "part-plan", part: "shelf", task: "shelf-task" }],
    ["c2", { tool: "contract", of: "shelf", lines: [{ text: "List seeds.", from: [] }] }],
    ["sort", { tool: "step", part: "shelf", name: "Sort", text: "Sort.", shows: "Sorted." }],
    ["label", { tool: "step", part: "shelf", name: "Label", text: "Label.", shows: "Labelled." }],
    [
      "c3",
      {
        tool: "shape",
        of: "shelf",
        files: [
          {
            path: "src/shelf.ts",
            state: "new",
            things: [
              {
                name: "addSeed",
                step: "sort",
                text: "Add.",
                uses: ["tidy", "seed-table.json"],
                ...sig("addSeed"),
              },
              { name: "tidy", step: "sort", text: "Tidy.", ...sig("tidy") },
              { name: "listSeeds", step: "sort", text: "List.", ...sig("listSeeds") },
              { name: "Seed", kind: "data", step: "sort", text: "A seed.", fields: [] },
            ],
          },
          {
            path: "data/seed-table.json",
            state: "new",
            things: [
              { name: "seed-table.json", kind: "other", step: "sort", text: "Stored seeds." },
            ],
          },
          {
            path: "src/label.ts",
            state: "new",
            things: [
              {
                name: "labelAll",
                step: "label",
                text: "Label them.",
                uses: ["addSeed", "seed-table.json"],
                takes: ["Seed"],
                ...sig("labelAll"),
              },
            ],
          },
        ],
      },
    ],
    ["bed", { tool: "part", name: "Seed bed", text: "Sow seeds." }],
    ["c5", { tool: "part-plan", part: "bed", task: "bed-task" }],
    [
      "c4",
      {
        tool: "shape",
        of: "bed",
        files: [
          {
            path: "src/bed.ts",
            state: "new",
            things: [{ name: "sow", text: "Sow.", uses: ["shelf:src/shelf.ts:listSeeds"] }],
          },
        ],
      },
    ],
  ];
  const answers = (options.accepted ?? []).flatMap((of): (readonly [string, PlanRead])[] => [
    [`cpropose-${of}`, { tool: "propose", operation: "contract", value: of }],
    [`canswer-${of}`, { tool: "answer", proposal: `cpropose-${of}`, accept: true }],
    [`propose-${of}`, { tool: "propose", operation: "shape", value: of }],
    [`answer-${of}`, { tool: "answer", proposal: `propose-${of}`, accept: true }],
  ]);
  const all = plansOf([...calls, ...answers].map(([id, call]) => listedCall(id, call)));
  const shelf = all.find((each) => each.of === "shelf");
  if (!shelf) throw new Error("The shelf plan is missing.");
  return { all, shelf };
}

const keys = (set: ReadonlySet<string>) => [...set].sort();

describe("which names need a signature", () => {
  test("a name another step or another plan's shape uses is shared, others are not", () => {
    const { all, shelf } = plans({ signed: [] });
    const shared = sharedNames(shelf, all, shapeGraph(shelf, all));
    expect(keys(shared)).toEqual(["src/shelf.ts:addSeed", "src/shelf.ts:listSeeds"]);
  });

  test("data structures are never asked for a signature", () => {
    const { all, shelf } = plans({ signed: [] });
    expect(sharedNames(shelf, all, shapeGraph(shelf, all)).has("src/shelf.ts:Seed")).toBe(false);
  });

  test("a thing of kind other in a file that is no code file is not asked for a signature", () => {
    const { all, shelf } = plans({ signed: [] });
    const graph = shapeGraph(shelf, all);
    expect(graph.names.has("data/seed-table.json:seed-table.json")).toBe(true);
    expect(sharedNames(shelf, all, graph).has("data/seed-table.json:seed-table.json")).toBe(false);
    expect(
      planFindings(shelf, all).filter(
        (each) =>
          each.about.kind === "name" &&
          each.about.name === "seed-table.json" &&
          each.text.includes("signature"),
      ),
    ).toEqual([]);
  });

  test("a thing of kind other in a code file is asked for a signature where it is shared", () => {
    const { all, shelf } = plans({ signed: [] });
    const files = shelf.shape.files.map((file) => ({
      ...file,
      things: [
        ...file.things.map((thing) =>
          thing.name === "addSeed" || thing.name === "labelAll"
            ? { ...thing, uses: [...(thing.uses ?? []), "run-flag"] }
            : thing,
        ),
        ...(file.path === "src/shelf.ts"
          ? [{ name: "run-flag", kind: "other" as const, step: "sort", text: "A command." }]
          : []),
      ],
    }));
    const changed = { ...shelf, shape: { ...shelf.shape, files } };
    const among = all.map((each) => (each.of === changed.of ? changed : each));
    const graph = shapeGraph(changed, among);
    expect(sharedNames(changed, among, graph).has("src/shelf.ts:run-flag")).toBe(true);
    expect(
      planFindings(changed, among).filter(
        (each) => each.about.kind === "name" && each.about.name === "run-flag",
      ),
    ).toEqual([
      expect.objectContaining({
        text: "Another step or plan uses this name, so it needs a signature.",
      }),
    ]);
  });

  test("a finding says what kind of finding and of what kind of thing it is", () => {
    const { all, shelf } = plans({ signed: ["addSeed", "tidy"] });
    const found = signatureFindings(shelf, all, shapeGraph(shelf, all));
    expect(found.map(({ name, kind, thing }) => [name, kind, thing])).toEqual([
      ["tidy", "unneeded", null],
      ["listSeeds", "missing", null],
    ]);
  });

  test("the plan check finds a shared name without a signature and an unshared name with one", () => {
    const { all, shelf } = plans({ signed: ["addSeed", "tidy"] });
    const found = planFindings(shelf, all).filter((each) => each.text.includes("signature"));
    expect(found).toEqual([
      {
        in: "shape",
        about: { kind: "name", path: "src/shelf.ts", name: "tidy" },
        text: "No other step or plan uses this name, so it needs no signature: remove the signature.",
        signature: { kind: "unneeded", thing: null },
      },
      {
        in: "shape",
        about: { kind: "name", path: "src/shelf.ts", name: "listSeeds" },
        text: "Another step or plan uses this name, so it needs a signature.",
        signature: { kind: "missing", thing: null },
      },
    ]);
  });

  test("a shape with signatures where they belong has no such finding", () => {
    const { all, shelf } = plans({ signed: ["addSeed", "listSeeds"] });
    const texts = planFindings(shelf, all).map((each) => each.text);
    expect(texts.filter((text) => text.includes("signature"))).toEqual([]);
  });

  test("an accepted shape is not asked for signatures", () => {
    const { all, shelf } = plans({ signed: ["tidy"], accepted: ["shelf"] });
    expect(planFindings(shelf, all).filter((each) => each.text.includes("signature"))).toEqual([]);
  });

  test("the plan that uses a name of another plan without a signature is told", () => {
    const { all } = plans({ signed: [] });
    const bed = all.find((each) => each.of === "bed");
    if (!bed) throw new Error("The bed plan is missing.");
    expect(planFindings(bed, all).filter((each) => each.text.includes("signature"))).toEqual([
      {
        in: "shape",
        about: { kind: "name", path: "src/bed.ts", name: "sow" },
        text: "The name “listSeeds” of the shape of “Seed shelf” has no signature yet: ask for one in that plan.",
        signature: { kind: "other-plan", thing: null, detail: "“listSeeds” of “Seed shelf”" },
      },
    ]);
    const done = plans({ signed: [], accepted: ["shelf"] });
    const bedAgain = done.all.find((each) => each.of === "bed");
    if (!bedAgain) throw new Error("The bed plan is missing.");
    expect(
      planFindings(bedAgain, done.all).filter((each) => each.text.includes("signature")),
    ).toEqual([]);
  });

  test("a type in a signature that names nothing is found", () => {
    const { all, shelf } = plans({ signed: [] });
    const typo: Signature = { params: [{ name: "seed", type: { is: "named", name: "Pakcet" } }] };
    const file = shelf.shape.files[0];
    if (!file) throw new Error("no file");
    const typed = {
      ...shelf,
      shape: {
        ...shelf.shape,
        files: [
          {
            ...file,
            things: file.things.map((thing) =>
              thing.name === "addSeed" ? { ...thing, signature: typo } : thing,
            ),
          },
        ],
      },
    };
    const found = planFindings(typed, all).filter((each) => each.text.includes("Pakcet"));
    expect(found).toEqual([
      {
        in: "shape",
        about: { kind: "name", path: "src/shelf.ts", name: "addSeed" },
        text: "The type “Pakcet” in this signature is no name of this shape, of another plan's shape, or outside the code: fix the spelling, or add it to outside.",
        signature: { kind: "type-none", thing: null, detail: "“Pakcet”" },
      },
    ]);
  });

  test("a type that two things share is told apart, not called missing", () => {
    const { all, shelf } = plans({ signed: [] });
    const file = shelf.shape.files[0];
    if (!file) throw new Error("no file");
    const twin = {
      path: "src/other.ts",
      state: "new" as const,
      things: [{ name: "addSeed", text: "Twin." }],
    };
    const ambiguous: Signature = {
      params: [{ name: "seed", type: { is: "named", name: "addSeed" } }],
    };
    const typed = {
      ...shelf,
      shape: {
        ...shelf.shape,
        files: [
          {
            ...file,
            things: file.things.map((thing) =>
              thing.name === "listSeeds" ? { ...thing, signature: ambiguous } : thing,
            ),
          },
          twin,
        ],
      },
    };
    const found = planFindings(typed, all).filter((each) => each.text.includes("“addSeed”"));
    expect(found.map((each) => each.text)).toEqual([
      expect.stringContaining("is the name of 2 things"),
    ]);
  });
});
