import { describe, expect, test } from "bun:test";
import { approvedCommand, permittedCommand } from "../../../server/builds/approved.ts";
import { settingDesk } from "../../../server/settings/desk.ts";
import { effortKey, modelKey, SESSION_KINDS } from "../../../shared/sessions.ts";

const desk = (values: Record<string, Record<string, string>> = {}) =>
  settingDesk({
    kept: { values, areas: {} },
    events: () => [],
    fallback: () => null,
    save: async () => {},
  });

describe("building without the author", () => {
  test("the nearest setting wins: all projects, then the project", async () => {
    const lift = desk({ all: { "build.without": "on" } });
    expect(lift.settingOf("build.without", { project: "garden" })).toEqual({
      value: "on",
      from: { kind: "all" },
    });
    await lift.answer("setting-set", { project: "garden", key: "build.without", value: "off" });
    expect(lift.settingOf("build.without", { project: "garden" }).value).toBe("off");
    expect(lift.settingOf("build.without", { project: "orchard" }).value).toBe("on");
    await lift.answer("setting-set", { project: "garden", key: "build.without", value: null });
    expect(lift.settingOf("build.without", { project: "garden" }).value).toBe("on");
  });

  test("it is off where nothing says, and a plan or row does not set it", async () => {
    const lift = desk();
    expect(lift.settingOf("build.without", { project: "garden" }).value).toBe("off");
    await expect(
      lift.answer("setting-set", {
        project: "garden",
        plan: "p1",
        key: "build.without",
        value: "on",
      }),
    ).rejects.toThrow("No setting");
  });

  test("commands run without asking in a project that builds without her", async () => {
    const project = "garden-without";
    const lift = desk();
    const command = "bun test";
    const waiting = permittedCommand(project, command);
    expect(approvedCommand(project, "tests", command)).toBeNull();
    await lift.answer("setting-set", { project, key: "build.without", value: "on" });
    expect(await permittedCommand(project, command)).toEqual(["bun", "test"]);
    void waiting;
  });
});

describe("the coordinator's model", () => {
  test("is a kind of session beside chat and planning, set like the others", async () => {
    expect(SESSION_KINDS).toContain("coordinator");
    expect(modelKey("coordinator")).toBe("session.coordinator.model");
    expect(effortKey("coordinator")).toBe("session.coordinator.effort");
    const lift = desk({ all: { [modelKey("coordinator")]: "opus" } });
    expect(lift.ranWith("coordinator", { project: "garden" })).toEqual({
      model: "opus",
      effort: null,
    });
    await lift.answer("setting-set", {
      project: "garden",
      key: modelKey("coordinator"),
      value: "haiku",
    });
    expect(lift.ranWith("coordinator", { project: "garden" }).model).toBe("haiku");
  });
});
