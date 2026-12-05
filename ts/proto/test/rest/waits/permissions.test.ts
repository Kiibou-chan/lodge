import { describe, expect, test } from "bun:test";
import { permissionWaits } from "../../../server/waits/permissions.ts";
import { event } from "../fixture.ts";

const session = { kind: "call", by: "session" } as const;
const request = { at: "2026-12-01T10:00:00.000Z" };

describe("waiting approvals", () => {
  test("words each kind of request and links one of a step to its build", () => {
    const items = permissionWaits("garden", [
      { id: "a", kind: "command", text: "bun test", step: "row", run: "run-1", ...request },
      { id: "b", kind: "repository", text: "/seed-shelf", ...request },
      { id: "c", kind: "sandbox", text: "", ...request },
    ]);
    expect(items).toMatchObject([
      {
        kind: "part",
        what: "permission",
        id: "permission-a",
        project: "garden",
        question: "A build asks to run a command",
        build: { step: "row", run: "run-1" },
        at: request.at,
      },
      { id: "permission-b", question: "A build asks to use a Git repository", build: null },
      { id: "permission-c", question: "The build sandbox could not start", build: null },
    ]);
  });

  test("names the part a request of the merge agent is about", () => {
    const events = [event("seeds", { ...session, tool: "part", name: "Seeds", text: "" })];
    expect(
      permissionWaits(
        "garden",
        [{ id: "d", kind: "command", text: "bun test", part: "seeds", ...request }],
        events,
      ),
    ).toMatchObject([{ about: { id: "seeds", title: "Seeds" }, build: null }]);
  });
});
