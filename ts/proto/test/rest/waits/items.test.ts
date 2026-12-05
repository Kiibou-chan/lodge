import { describe, expect, test } from "bun:test";
import { partWaitsIn } from "../../../server/waits/items.ts";
import { buildThread } from "../../../shared/building.ts";
import { gardenPlan } from "../../shared/garden.ts";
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
    expect(partWaitsIn("garden", events, new Map(), false)).toMatchObject([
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

  const asked = () => {
    const { log, part, sort } = gardenPlan();
    log.put({ ...session, tool: "build", step: sort });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "asks",
      text: "Which tray?",
      files: [],
    });
    return { log, part, sort };
  };
  const kinds = (events: Parameters<typeof partWaitsIn>[1], without: boolean) =>
    partWaitsIn("garden", events, new Map(), without).map((wait) => wait.what);

  test("a builder's question waits for her only once the coordinator passed it on", () => {
    const { log, sort } = asked();
    expect(kinds(log.events, false)).not.toContain("asks");
    log.put({ ...session, tool: "build-pass", step: sort, text: "It is hers." });
    expect(kinds(log.events, false)).toContain("asks");
  });

  test("a step that waits for a look is hers only where the build does not run without her", () => {
    const { log, sort } = gardenPlan();
    log.put({ kind: "call", by: "person", tool: "waits", levels: ["step"] });
    log.put({ ...session, tool: "build", step: sort });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "built",
      text: "Done.",
      files: [],
      run: "run",
      waits: 1,
    });
    expect(kinds(log.events, false)).toContain("look");
    expect(kinds(log.events, true)).not.toContain("look");
  });

  test("a card the coordinator raised in the build chat waits for her until she answers", () => {
    const { log, part } = gardenPlan();
    log.put({
      ...session,
      tool: "talk-ask",
      thread: buildThread(part),
      of: buildThread(part),
      task: "build",
      key: "tray",
      area: "shelf",
      text: "Which tray first?",
      would: "The order of the shelf.",
    } as never);
    expect(partWaitsIn("garden", log.events, new Map(), false)).toMatchObject([
      { what: "card", plan: part, question: "Which tray first?" },
    ]);
    log.put({
      kind: "call",
      by: "person",
      tool: "talk-answer",
      thread: buildThread(part),
      of: buildThread(part),
      task: "build",
      key: "tray",
      text: "The top tray.",
    } as never);
    expect(partWaitsIn("garden", log.events, new Map(), false)).toEqual([]);
  });
});
