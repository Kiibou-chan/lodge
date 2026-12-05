import { describe, expect, test } from "bun:test";
import { lanesOf } from "../../../server/drawings/lanes.ts";
import { event } from "../fixture.ts";

describe("Git lanes from chat events", () => {
  test("draws a kept build off the active lane until it is restored", () => {
    const session = { kind: "call", by: "session" } as const;
    const person = { kind: "call", by: "person" } as const;
    const events = [
      event("seeds", { ...session, tool: "part", name: "Seeds", text: "" }),
      event("jars", {
        ...session,
        tool: "step",
        part: "seeds",
        name: "Seed jars",
        text: "",
        shows: "",
      }),
      event("shelf", {
        ...session,
        tool: "step",
        part: "seeds",
        name: "Seed shelf",
        text: "",
        shows: "",
      }),
      event("jars-built", {
        ...session,
        tool: "built",
        step: "jars",
        outcome: "built",
        text: "",
        files: [],
        branch: "seeds",
        commit: "jars-tip",
      }),
      event("shelf-built", {
        ...session,
        tool: "built",
        step: "shelf",
        outcome: "built",
        text: "",
        files: [],
        branch: "seeds",
        commit: "shelf-tip",
      }),
      event("kept", {
        ...person,
        tool: "take-back",
        what: { kind: "build", step: "shelf" },
        plan: "seeds",
        text: "Seed shelf",
        also: [],
        events: ["shelf-built"],
        keep: true,
        branches: [
          {
            part: "seeds",
            branch: "seeds",
            from: "shelf-tip",
            to: "jars-tip",
            ref: "refs/lodge/kept/seeds",
          },
        ],
      }),
    ];
    expect(lanesOf(events).lanes).toMatchObject([
      {
        part: "seeds",
        unmerged: 1,
        commits: [{ commit: "jars-tip" }],
        kept: [{ run: "kept", after: 1, commits: [{ commit: "shelf-tip" }] }],
      },
    ]);
    expect(
      lanesOf([...events, event("restored", { ...person, tool: "bring-back", run: "kept" })]).lanes,
    ).toMatchObject([{ part: "seeds", unmerged: 2, kept: [] }]);
  });
});
