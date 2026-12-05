import { describe, expect, mock, test } from "bun:test";
import { traceOperation } from "../../server/folders/traceOperation.ts";

describe("session tracing", () => {
  for (const [operation, target] of [
    ["ask", { ref: "s-seed-shelf" }],
    ["reply", { thread: "q-seed-shelf" }],
    ["close", { thread: "q-seed-shelf" }],
  ] as const) {
    test(`forwards the author of a thread ${operation}`, async () => {
      const body = { project: "garden", by: "mira", ...target };
      const dispatch = mock(async () => Response.json({ result: null }));
      const trace = mock(async () => Response.json({ result: null }));
      await traceOperation(operation, body, dispatch, trace);
      expect(dispatch).toHaveBeenCalledWith(operation, body);
      expect(trace).not.toHaveBeenCalled();
    });
  }
  test("traces a plan's read and forwards its author", async () => {
    const dispatch = mock(async () => Response.json({ result: null }));
    const trace = mock(
      async (
        _project: string,
        _thread: string | null,
        _about: string,
        read: () => Promise<Response>,
      ) => read(),
    );
    await traceOperation(
      "file-read",
      { project: "garden", thread: "shelf-plan", path: "seeds.txt", by: "mira", trace: "session" },
      dispatch,
      trace,
    );
    expect(trace).toHaveBeenCalledWith("garden", "shelf-plan", "seeds.txt", expect.any(Function));
    expect(dispatch).toHaveBeenCalledWith("file-read", {
      project: "garden",
      path: "seeds.txt",
      by: "mira",
    });
  });

  test("still traces a read from the existing session tool client", async () => {
    const dispatch = mock(async () => Response.json({ result: null }));
    const trace = mock(
      async (
        _project: string,
        _thread: string | null,
        _about: string,
        read: () => Promise<Response>,
      ) => read(),
    );
    await traceOperation(
      "search",
      { project: "garden", by: "session", query: "seeds" },
      dispatch,
      trace,
    );
    expect(trace).toHaveBeenCalledWith("garden", null, "seeds", expect.any(Function));
    expect(dispatch).toHaveBeenCalledWith("search", { project: "garden", query: "seeds" });
  });
});
