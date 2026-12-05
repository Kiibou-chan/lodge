import { describe, expect, test } from "bun:test";
import { COMMIT_FAILED } from "../../server/builds/refusals.ts";
import { deskFixture } from "./deskFixture.ts";
import { call, project, scratch } from "./fixtures.ts";

// The coordinator is a session: it has no page to reload, no Git to repair, and no Settings.
const PERSON = /Reload|Resolve the Git error|page/u;

describe("what the coordinator is told when the desk refuses", () => {
  test("an unknown step points to build-steps", () =>
    scratch(async (path) => {
      const f = await deskFixture(path);
      const desk = f.buildDesk(f.deps);
      const refusal = String(
        await desk.back(project, "nowhere", "Use the top shelf.").catch(String),
      );
      expect(refusal).toContain("`build-steps`");
      expect(refusal).not.toMatch(PERSON);
    }));

  test("a project without a folder is for the author to settle", () =>
    scratch(async (path) => {
      const f = await deskFixture(path);
      const desk = f.buildDesk({ ...f.deps, folder: () => undefined });
      const refusal = String(await desk.coordinate(project, "row").catch(String));
      expect(refusal).toContain("Tell the author");
      expect(refusal).not.toMatch(PERSON);
    }));

  test("a step that needs the author's approval again is for the author to settle", () =>
    scratch(async (path) => {
      const f = await deskFixture(path);
      f.events.push(
        call("run", { kind: "call", by: "session", tool: "build", step: "row" }),
        call("question", {
          kind: "call",
          by: "session",
          tool: "built",
          step: "row",
          outcome: "asks",
          text: "Which shelf?",
          files: [],
          run: "run",
        }),
        call("new-contract", {
          kind: "call",
          by: "session",
          tool: "contract",
          of: "part",
          lines: [{ text: "Sort seeds and bulbs.", from: [] }],
        }),
      );
      const desk = f.buildDesk(f.deps);
      const refusal = String(await desk.back(project, "row", "Use the top shelf.").catch(String));
      expect(refusal).toContain("author");
      expect(refusal).not.toMatch(PERSON);
    }));

  test("a step the author's Git could not save is for the author to settle", () =>
    scratch(async (path) => {
      const f = await deskFixture(path);
      f.events.push(
        call("lost", {
          kind: "call",
          by: "session",
          tool: "built",
          step: "row",
          outcome: "failed",
          text: `${COMMIT_FAILED}Index is locked.`,
          files: [],
        }),
      );
      const later = f.events.find((event) => event.id === "later");
      if (later?.kind !== "call" || later.tool !== "step") throw new Error("Missing step");
      f.events[f.events.indexOf(later)] = { ...later, after: [] };
      const desk = f.buildDesk(f.deps);
      const refusal = String(await desk.coordinate(project, "later").catch(String));
      expect(refusal).toContain("author");
      expect(refusal).not.toMatch(PERSON);
    }));
});
