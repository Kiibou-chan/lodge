import { describe, expect, test } from "bun:test";
import { builderCall } from "../../server/builds/calls.ts";
import { openBuild } from "../../server/builds/capabilities.ts";
import { at, began, call, memoryJournal, project, run } from "./fixtures.ts";

const depsOf = (memory: ReturnType<typeof memoryJournal>) => ({
  journal: memory.journal,
  events: () => [
    began,
    call("halt", { kind: "call", by: "person", tool: "build-stop", step: "row" }),
  ],
  folder: () => undefined,
  statement: async () => "",
  rules: () => [],
  ask: null,
  checks: { timingOf: () => "off" as const, areaOwner: () => null },
});

describe("builder calls", () => {
  test("refuses commands and results from a stopped build before journal access", async () => {
    const memory = memoryJournal([{ at, kind: "began", step: "row", model: "fixture" }]);

    for (const tool of ["tests-with", "starts-with", "result"]) {
      await expect(
        builderCall(depsOf(memory), { project, run, tool, command: "bun test" }),
      ).rejects.toThrow("no longer active");
    }
    expect(memory.loaded).toEqual([]);
    expect(memory.added).toEqual([]);
  });
});

test("accepts a proposal only with the capability for that project and run", async () => {
  const memory = memoryJournal([{ at, kind: "began", step: "row", model: "fixture" }]);
  const deps = { ...depsOf(memory), events: () => [began] };
  const capability = openBuild(project, run);
  const body = { project, run, tool: "tests-with", command: "bun test", token: capability.token };
  try {
    await expect(builderCall(deps, { ...body, project: "garden-plan" })).rejects.toThrow(
      "no longer active",
    );
    await expect(builderCall(deps, { ...body, run: "build-2" })).rejects.toThrow(
      "no longer active",
    );
    await builderCall(deps, body);
  } finally {
    capability.close();
  }
  await expect(builderCall(deps, body)).rejects.toThrow("no longer active");
  expect(memory.added).toEqual([project]);
});
