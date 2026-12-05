import { describe, expect, test } from "bun:test";
import { settingDesk } from "../../../server/settings/desk.ts";

const desk = (values: Record<string, Record<string, string>> = {}) =>
  settingDesk({
    kept: { values, areas: {} },
    events: () => [],
    fallback: () => null,
    save: async () => {},
  });
const read = async (lift: ReturnType<typeof desk>, project: string | null) =>
  (await lift.answer("settings-read", { project })) as {
    values: Record<string, { own: string | null; above: { value: string | null } }>;
  };

describe("how the shape of the code is written", () => {
  test("the language is TypeScript where nothing says, and the templates are the language's own", () => {
    const lift = desk();
    expect(lift.settingOf("code.language", { project: "garden" }).value).toBe("typescript");
    expect(lift.settingOf("code.fails", { project: "garden" }).value).toBeNull();
    expect(lift.settingOf("code.later", { project: "garden" }).value).toBeNull();
  });

  test("the nearest setting wins: all projects, then the project", async () => {
    const lift = desk();
    await lift.answer("setting-set", { project: null, key: "code.language", value: "kotlin" });
    await lift.answer("setting-set", { project: null, key: "code.later", value: "suspend" });
    await lift.answer("setting-set", { project: "garden", key: "code.language", value: "plain" });
    expect(lift.settingOf("code.language", { project: "garden" }).value).toBe("plain");
    expect(lift.settingOf("code.language", { project: "orchard" }).value).toBe("kotlin");
    expect(lift.settingOf("code.later", { project: "garden" }).value).toBe("suspend");
    const own = (await read(lift, "garden")).values["code.language"];
    expect(own).toMatchObject({ own: "plain", above: { value: "kotlin" } });
  });

  test("the templates are free text with T, and the language is one of three", async () => {
    const lift = desk();
    await lift.answer("setting-set", {
      project: "garden",
      key: "code.fails",
      value: "Outcome<T, E>",
    });
    expect(lift.settingOf("code.fails", { project: "garden" }).value).toBe("Outcome<T, E>");
    await expect(
      lift.answer("setting-set", { project: "garden", key: "code.fails", value: "throws" }),
    ).rejects.toThrow("has no T");
    await expect(
      lift.answer("setting-set", { project: "garden", key: "code.later", value: "  " }),
    ).rejects.toThrow("empty");
    await expect(
      lift.answer("setting-set", { project: "garden", key: "code.language", value: "cobol" }),
    ).rejects.toThrow("not a value");
    await lift.answer("setting-set", { project: "garden", key: "code.fails", value: null });
    expect(lift.settingOf("code.fails", { project: "garden" }).value).toBeNull();
  });

  test("the stacks of session settings leave them to the code settings page", async () => {
    const lift = desk();
    await lift.answer("setting-set", { project: "garden", key: "code.language", value: "kotlin" });
    const stacks = (await lift.answer("setting-stack", { project: "garden" })) as { key: string }[];
    expect(stacks.some((stack) => stack.key.startsWith("code."))).toBe(false);
    expect(stacks.length).toBeGreaterThan(0);
  });

  test("a plan or a row does not set them", async () => {
    await expect(
      desk().answer("setting-set", {
        project: "garden",
        plan: "p1",
        key: "code.language",
        value: "kotlin",
      }),
    ).rejects.toThrow("No setting");
  });
});
