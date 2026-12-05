import { describe, expect, test } from "bun:test";
import { buildJournal } from "../../server/builds/journal.ts";
import { project, run, scratch } from "./fixtures.ts";

describe("build journal", () => {
  test("reloads entries in order and selects only the requested run", () =>
    scratch(async (folder) => {
      const journal = buildJournal(folder);
      await journal.add(project, run, { kind: "began", step: "row", model: "fixture" });
      await journal.add(project, "another-run", { kind: "read", path: "notes.txt" });
      await journal.add(project, run, { kind: "write", path: "seed.txt" });
      const reloaded = buildJournal(folder);
      await reloaded.load(project);
      expect(reloaded.of(project, run).map((entry) => entry.kind)).toEqual(["began", "write"]);
      expect(reloaded.all(project).map((entry) => entry.run)).toEqual([run, "another-run", run]);
    }));
});
