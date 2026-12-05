import { describe, expect, test } from "bun:test";
import { buildPages } from "../../server/builds/pages.ts";
import { at, began, call, checkpoint, memoryJournal, project, run } from "./fixtures.ts";

describe("keeping build findings", () => {
  test("checks the project, run, and outstanding items before appending", async () => {
    const memory = memoryJournal();
    const pages = buildPages({
      journal: memory.journal,
      events: (key) => (key === project ? [began] : []),
      folder: () => undefined,
      statement: async () => "",
      rules: () => [],
      ask: null,
      checks: { timingOf: () => "off", areaOwner: () => null },
      ok: async () => {},
      back: async () => {},
    });
    for (const body of [
      { project: "../neighbour", run },
      { project, run: "missing" },
      { project, run },
    ]) {
      await expect(pages.answer("build-keep", { ...body, items: ["f1"] })).rejects.toThrow();
      expect(memory.added).toEqual([]);
    }
    expect(memory.loaded).toEqual([project]);
  });
});

test("keeps an outstanding item once and refuses a mixed batch before writing", async () => {
  const point = checkpoint("", [], "step").point;
  const memory = memoryJournal([
    { at, kind: "began", step: "row", model: "fixture" },
    point,
    {
      at,
      kind: "check",
      checkpoint: point.id,
      check: "as-planned",
      outcome: "found",
      read: "shape",
      found: [{ id: "f1", text: "The seed shelf has no labels." }],
    },
  ]);
  const end = call("finished", {
    kind: "call",
    by: "session",
    tool: "built",
    step: "row",
    outcome: "built",
    text: "Sorted.",
    files: [],
  });
  const pages = buildPages({
    journal: memory.journal,
    events: () => [began, end],
    folder: () => undefined,
    statement: async () => "",
    rules: () => [],
    ask: null,
    checks: { timingOf: () => "off", areaOwner: () => null },
    ok: async () => {},
    back: async () => {},
  });
  await expect(
    pages.answer("build-keep", { project, run, items: ["f1", "unknown"] }),
  ).rejects.toThrow("no longer waiting");
  expect(memory.added).toEqual([]);
  await pages.answer("build-keep", { project, run, items: ["f1"] });
  await expect(pages.answer("build-keep", { project, run, items: ["f1"] })).rejects.toThrow(
    "no longer waiting",
  );
  expect(memory.entries.filter((entry) => entry.kind === "kept")).toEqual([
    { at, kind: "kept", item: "f1" },
  ]);
});

test("uses the displayed Start declaration and rejects it if a newer one arrives", async () => {
  const declaration = {
    at,
    kind: "starts-with",
    command: "bun run preview",
    address: "http://localhost:3100",
  } as const;
  const memory = memoryJournal([declaration]);
  const launched: unknown[] = [];
  const pages = buildPages(
    {
      journal: memory.journal,
      events: () => [began],
      folder: () => "/seed-shelf/worktree",
      statement: async () => "",
      rules: () => [],
      ask: null,
      checks: { timingOf: () => "off", areaOwner: () => null },
      ok: async () => {},
      back: async () => {},
    },
    {
      projectStarts: () => ({
        start: (...args) => {
          launched.push(args);
        },
        state: () => null,
        stop: () => {},
      }),
      permittedCommand: async (_project, text) => ["sh", "-c", text],
      checkSandbox: async () => {},
      runIn: async () => ({ code: 0, output: "", timedOut: false }),
    },
  );
  const view = (await pages.answer("build-view", { project, run })) as {
    starts: typeof declaration;
  };
  await pages.answer("project-start", { project, run, ...view.starts });
  expect(launched[0]).toEqual([
    project,
    "/seed-shelf/worktree",
    ["sh", "-c", declaration.command],
    declaration.address,
    true,
  ]);
  memory.entries.push({ ...declaration, address: "http://localhost:3200" });
  await expect(pages.answer("project-start", { project, run, ...view.starts })).rejects.toThrow(
    "start command has changed",
  );
  expect(launched).toHaveLength(1);
});

test("rechecks the outstanding findings after a concurrent Send", async () => {
  const point = checkpoint("", [], "step").point;
  const memory = memoryJournal([
    { at, kind: "began", step: "row", model: "fixture" },
    point,
    {
      at,
      kind: "check",
      checkpoint: point.id,
      check: "as-planned",
      outcome: "found",
      read: "shape",
      found: [{ id: "f1", text: "The seed shelf has no labels." }],
    },
  ]);
  const end = call("finished", {
    kind: "call",
    by: "session",
    tool: "built",
    step: "row",
    outcome: "built",
    text: "Sorted.",
    files: [],
  });
  const sending = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  const pages = buildPages({
    journal: memory.journal,
    events: () => [began, end],
    folder: () => undefined,
    statement: async () => "",
    rules: () => [],
    ask: null,
    checks: { timingOf: () => "off", areaOwner: () => null },
    ok: async () => {},
    back: async () => {
      sending.resolve();
      await resume.promise;
    },
  });
  const body = { project, run, items: ["f1"] };
  const sent = pages.answer("build-send", { ...body, text: "Label the shelves." });
  await sending.promise;
  const kept = pages.answer("build-keep", body);
  resume.resolve();
  await sent;
  await expect(kept).rejects.toThrow("no longer waiting");
  expect(memory.entries.filter(({ kind }) => kind === "kept" || kind === "sent")).toMatchObject([
    { kind: "sent", item: "f1" },
  ]);
});

test("Try checks the sandbox and runs the approved result command in the worktree", async () => {
  const command = "bun run show-shelf";
  const memory = memoryJournal([
    {
      at,
      kind: "result",
      text: "The shelf is sorted.",
      shows: { kind: "command", command },
      unchecked: [],
    },
  ]);
  const seen: unknown[] = [];
  const pages = buildPages(
    {
      journal: memory.journal,
      events: () => [began],
      folder: () => "/seed-shelf/worktree",
      statement: async () => "",
      rules: () => [],
      ask: null,
      checks: { timingOf: () => "off", areaOwner: () => null },
      ok: async () => {},
      back: async () => {},
    },
    {
      projectStarts: () => ({ start: () => {}, state: () => null, stop: () => {} }),
      permittedCommand: async (...args) => {
        seen.push(args);
        return ["sh", "-c", command];
      },
      checkSandbox: async (...args) => {
        seen.push(args);
      },
      runIn: async (...args) => {
        seen.push(args);
        return { code: 0, output: "Seeds sorted.", timedOut: false };
      },
    },
  );
  const result = await pages.answer("build-try", { project, run });
  expect(result).toMatchObject({ command, code: 0, output: "Seeds sorted." });
  expect(seen).toEqual([
    [project, command, undefined, { step: "row", run }],
    [project, "/seed-shelf/worktree"],
    ["/seed-shelf/worktree", ["sh", "-c", command], { isolate: true }],
  ]);
});
