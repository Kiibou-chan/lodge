import { describe, expect, test } from "bun:test";
import { preferenceDesk } from "../../../server/preferences/desk.ts";

describe("working preferences", () => {
  test("shows the project's own preferences before shared ones, and can move a preference", async () => {
    const at = "2026-01-01T00:00:00.000Z";
    const shared = { id: "p-1", scope: "all", text: "Name the jars.", at };
    const own = { id: "p-2", scope: "garden", text: "Group the seeds by shelf.", at };
    const unrelated = { id: "p-3", scope: "greenhouse", text: "List the plant trays.", at };
    const desk = preferenceDesk({
      kept: [shared, own, unrelated],
      save: async () => {},
      live: false,
    });
    expect(desk.inForce("garden").map(({ id }) => id)).toEqual(["p-2", "p-1"]);
    await desk.answer("preference-move", { id: "p-2", project: "greenhouse" });
    expect(desk.inForce("garden").map(({ id }) => id)).toEqual(["p-1"]);
    expect(desk.inForce("greenhouse").map(({ id }) => id)).toEqual(["p-2", "p-3", "p-1"]);
  });

  test("refuses a blank preference or a change to a missing preference", () => {
    const desk = preferenceDesk({ kept: [], save: async () => {}, live: false });
    expect(() => desk.answer("preference-add", { text: " " })).toThrow("Write the preference");
    expect(() => desk.answer("preference-remove", { id: "p-8" })).toThrow("preference is gone");
  });
});
