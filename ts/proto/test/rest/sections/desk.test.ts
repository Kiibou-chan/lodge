import { describe, expect, test } from "bun:test";
import { sectionDesk } from "../../../server/sections/desk.ts";

describe("section desk", () => {
  test("refuses a proposal when there is no model and rejects invalid manual sections", async () => {
    const desk = sectionDesk({
      kept: {},
      ask: undefined,
      save: async () => {
        throw new Error("Unexpected save");
      },
      areas: async () => {
        throw new Error("Unexpected area read");
      },
    });
    const place = { project: "garden", area: "Sowing" };
    await expect(desk.answer("sections-propose", place)).rejects.toThrow("without a model");
    await expect(
      desk.answer("sections-set", {
        ...place,
        sections: [{ name: "Seed shelf", entries: [42] }],
      }),
    ).rejects.toThrow("each section's name and its entries");
    expect(await desk.answer("sections-read", place)).toEqual({});
  });

  test("keeps explicitly accepted sections in their project and removes them on request", async () => {
    const saved: unknown[] = [];
    const desk = sectionDesk({
      kept: {},
      ask: undefined,
      save: async (value) => {
        saved.push(value);
      },
      areas: async () => [],
    });
    const place = { project: "garden", area: "Sowing" };
    const sections = [{ name: "Seed shelf", entries: ["jars", "labels"] }];
    expect(await desk.answer("sections-set", { ...place, sections })).toEqual({
      Sowing: { accepted: true, sections },
    });
    expect(await desk.answer("sections-read", { project: "greenhouse" })).toEqual({});
    expect(await desk.answer("sections-drop", place)).toEqual({});
    expect(saved).toHaveLength(2);
  });
});
