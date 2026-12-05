import { describe, expect, test } from "bun:test";
import { settingDesk } from "../../../server/settings/desk.ts";
import { modelKey } from "../../../shared/sessions.ts";

describe("settings desk", () => {
  test("uses the nearest value and inherits again when the project clears it", async () => {
    const key = modelKey("building");
    const place = { project: "garden" };
    const desk = settingDesk({
      kept: { values: { all: { [key]: "sonnet" } }, areas: {} },
      events: () => [],
      fallback: () => "haiku",
      save: async () => {},
    });
    await desk.answer("setting-set", { ...place, key, value: "opus" });
    expect(desk.settingOf(key, place)).toEqual({ value: "opus", from: { kind: "project" } });
    await desk.answer("setting-set", { ...place, key, value: null });
    expect(desk.settingOf(key, place)).toEqual({ value: "sonnet", from: { kind: "all" } });
  });

  test("refuses unsupported values and project-only settings at a row", async () => {
    const desk = settingDesk({
      kept: { values: {}, areas: {} },
      events: () => [],
      fallback: () => null,
      save: async () => {
        throw new Error("Unexpected save");
      },
    });
    await expect(
      desk.answer("setting-set", {
        project: "garden",
        key: modelKey("building"),
        value: "seed shelf",
      }),
    ).rejects.toThrow("not a value");
    await expect(
      desk.answer("setting-set", {
        project: "garden",
        row: "shelf",
        key: modelKey("chat"),
        value: "sonnet",
      }),
    ).rejects.toThrow("No setting");
  });
});
