import { describe, expect, test } from "bun:test";
import { planShapeCall } from "../../server/chats/planRead.ts";
import { threadNote } from "../../server/chats/runNotes.ts";
import { SESSION_TOOLS } from "../../server/chats/toolList.ts";
import { garden, propose } from "./fixtures.ts";

function shaped() {
  const { bed } = garden();
  const of = bed.thread ?? "";
  bed.put({
    kind: "call",
    by: "session",
    tool: "contract",
    of,
    lines: [
      { text: "List seeds.", from: [] },
      { text: "List bulbs.", from: [] },
    ],
  });
  bed.put({
    kind: "call",
    by: "person",
    tool: "answer",
    proposal: propose(bed, "contract"),
    accept: true,
    made: null,
  });
  bed.put({
    kind: "call",
    by: "session",
    tool: "shape",
    of,
    files: [
      {
        path: "src/bed.ts",
        state: "new",
        things: [
          { name: "listSeeds", kind: "function", text: "List the seeds." },
          { name: "Bulb", kind: "data", text: "A bulb in the bed." },
        ],
      },
    ],
    entries: [{ name: "List seeds", how: "click", uses: ["listSeeds"], lines: [1] }],
  });
  return { bed, of };
}

describe("plan-shape", () => {
  test("is a read tool of a plan's thread", () => {
    expect(SESSION_TOOLS.find((each) => each.name === "plan-shape")?.where).toBe("plan");
  });

  test("gives the files with their things, and the findings of the plan check", () => {
    const { bed, of } = shaped();
    const read = planShapeCall(bed, { tool: "plan-shape", of }) as {
      files: { path: string; things: { name: string; text: string }[] }[];
      findings: { about: unknown; text: string }[];
    };
    expect(read.files.map((file) => file.path)).toEqual(["src/bed.ts"]);
    expect(read.files[0]?.things.map((thing) => thing.name)).toEqual(["listSeeds", "Bulb"]);
    expect(read.files[0]?.things[1]?.text).toBe("A bulb in the bed.");
    expect(read.findings).toContainEqual(
      expect.objectContaining({
        about: { kind: "name", path: "src/bed.ts", name: "Bulb" },
        text: "No path from an entry of the shape reaches this name.",
      }),
    );
  });

  test("answers undefined for another tool", () => {
    const { bed, of } = shaped();
    expect(planShapeCall(bed, { tool: "plan-read", of })).toBeUndefined();
  });
});

describe("the note of the shape step", () => {
  test("names the shape and its findings, and the tool that reads both, on the shape step only", () => {
    const { bed, of } = shaped();
    const accept = (what: "plan") => {
      bed.put({
        kind: "call",
        by: "session",
        tool: "step",
        part: of,
        name: "List seeds",
        text: "List the seeds.",
        shows: "Seeds appear.",
        lines: [{ line: 1 }],
      });
      const proposal = bed.put({
        kind: "call",
        by: "session",
        tool: "propose",
        operation: what,
        title: "Plan",
        text: "Plan",
        value: of,
      }).id;
      bed.put({
        kind: "call",
        by: "person",
        tool: "answer",
        proposal,
        accept: true,
        made: null,
      });
    };
    expect(threadNote(bed, of)).not.toContain("plan-shape");
    accept("plan");
    const note = threadNote(bed, of);
    expect(note).toContain("plan-shape");
    expect(note).toMatch(/1 file/u);
    expect(note).toMatch(/2 names/u);
    expect(note).toMatch(/findings/u);
  });
});
