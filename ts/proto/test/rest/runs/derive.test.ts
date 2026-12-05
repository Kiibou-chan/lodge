import { describe, expect, test } from "bun:test";
import { journalRuns, placesOf } from "../../../server/runs/derive.ts";
import { event } from "../fixture.ts";

const session = { kind: "call", by: "session" } as const;

describe("run derivation", () => {
  test("finds the named part of a nested row and uses the latest names", () => {
    const places = placesOf([
      event("seeds", { ...session, tool: "part", name: "Seeds", text: "" }),
      event("shelf", {
        ...session,
        tool: "step",
        part: "seeds",
        sub: true,
        name: "Shelf",
        text: "",
        shows: "",
      }),
      event("jars", {
        ...session,
        tool: "step",
        part: "seeds",
        under: "shelf",
        name: "Jars",
        text: "",
        shows: "",
      }),
      event("rename", { ...session, tool: "step-edit", step: "jars", name: "Seed jars" }),
    ]);
    expect(places.names.get("jars")).toBe("Seed jars");
    expect(places.above("jars")).toBe("shelf");
    expect(places.partOf("jars")).toBe("seeds");
    expect(places.within("jars", "seeds")).toBe(true);
    expect(places.within("seeds", "jars")).toBe(false);
  });

  test("uses each build's recorded settings and falls back to the journal model for older builds", () => {
    const at = "2026-01-01T00:00:00.000Z";
    const cost = { tokens: 14, dollars: 0.02 };
    const runs = journalRuns(
      [
        { kind: "began", at, run: "older", step: "jars", model: "haiku" },
        { kind: "cost", at, run: "older", cost },
        { kind: "cost", at, run: "recent", cost },
      ],
      [
        event("recent", {
          ...session,
          tool: "build",
          step: "shelf",
          ran: { model: "sonnet", effort: "high" },
        }),
      ],
    );
    expect(runs).toMatchObject([
      { id: "older-builder", step: "jars", model: "haiku", effort: null, ...cost },
      { id: "recent-builder", step: "shelf", model: "sonnet", effort: "high", ...cost },
    ]);
  });
});
