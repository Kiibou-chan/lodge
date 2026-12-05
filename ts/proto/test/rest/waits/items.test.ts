import { describe, expect, test } from "bun:test";
import { partWaitsIn } from "../../../server/waits/items.ts";
import { event } from "../fixture.ts";

const session = { kind: "call", by: "session" } as const;

describe("waiting items", () => {
  test("shows open questions under their own plan and drops answered points", () => {
    const events = [
      event("seeds", { ...session, tool: "part", name: "Seeds", text: "" }),
      event("plan", { ...session, tool: "part-plan", part: "seeds", task: "garden-plan" }),
      event("shelf", { ...session, tool: "open-point", thread: "seeds", text: "Which shelf?" }),
      event("jars", { ...session, tool: "open-point", text: "How many jars?" }),
      event("mira-answer", {
        kind: "call",
        by: "person",
        tool: "respond",
        answers: [{ point: "jars", text: "Three." }],
      }),
    ];
    expect(partWaitsIn("garden", events, new Map())).toMatchObject([
      {
        id: "point-shelf",
        what: "point",
        project: "garden",
        plan: "seeds",
        question: "Which shelf?",
        about: { id: "seeds", title: "Seeds" },
        build: null,
      },
    ]);
  });
});
