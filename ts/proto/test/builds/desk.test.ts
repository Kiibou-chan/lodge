import { describe, expect, test } from "bun:test";
import { buildDesk } from "../../server/builds/desk.ts";
import type { BuildRun } from "../../server/builds/runner.ts";
import type { ChatEvent } from "../../server/chats/types.ts";
import { at, call, project, scratch } from "./fixtures.ts";

async function deskFixture(path: string) {
  const session = { kind: "call", by: "session" } as const;
  const step = { ...session, tool: "step", part: "part", shows: "Seeds are sorted" } as const;
  const events: ChatEvent[] = [
    call("part", { ...session, tool: "part", name: "Seed shelf", text: "Sort seeds." }),
    call("root", { ...session, tool: "part-plan", part: "part", task: "plan-chat" }),
    call("row", { ...step, name: "Sort seeds", text: "Sort the seeds." }),
    call("later", { ...step, name: "Label seeds", text: "Label sorted seeds.", after: ["row"] }),
    call("contract", {
      ...session,
      tool: "contract",
      of: "part",
      lines: [{ text: "Sort seeds.", from: [] }],
    }),
    call("contract-proposal", {
      ...session,
      tool: "propose",
      operation: "contract",
      title: "Sort seeds",
      value: "part",
      text: "Sort.",
    }),
    call("contract-go", {
      kind: "call",
      by: "person",
      tool: "answer",
      proposal: "contract-proposal",
      accept: true,
      made: null,
    }),
    call("proposal", {
      ...session,
      tool: "propose",
      operation: "plan",
      title: "Build the shelf",
      value: "part",
      text: "Sort and label.",
    }),
    call("go", {
      kind: "call",
      by: "person",
      tool: "answer",
      proposal: "proposal",
      accept: true,
      made: null,
    }),
    call("shape-proposal", {
      ...session,
      tool: "propose",
      operation: "shape",
      title: "Files for the shelf",
      value: "part",
      text: "One file.",
    }),
    call("shape-go", {
      kind: "call",
      by: "person",
      tool: "answer",
      proposal: "shape-proposal",
      accept: true,
      made: null,
    }),
  ];
  const outcome = Promise.withResolvers<ChatEvent>();
  const deps: Parameters<typeof buildDesk>[0] = {
    events: () => events,
    note: (_key, event) => {
      const placed = call(`event-${events.length}`, event);
      events.push(placed);
      if (placed.kind === "call" && placed.tool === "built") outcome.resolve(placed);
    },
    folder: () => path,
    statement: async () => "",
    label: () => "Seed shelf",
    live: true,
    pages: {
      began: async () => ({ at, kind: "began", step: "row", model: "fixture" }),
      heard: () => {},
      waits: async () => 0,
      brief: async () => [],
    },
  };
  const workingCopy = async () => ({ path, branch: "lodge/seed-shelf" });
  return { buildDesk, deps, events, outcome, workingCopy };
}

describe("build desk", () => {
  test("holds the slot during stop and never launches after worktree setup", () =>
    scratch(async (path) => {
      const f = await deskFixture(path);
      const prepared = Promise.withResolvers<Awaited<ReturnType<typeof f.workingCopy>>>();
      let launches = 0;
      const desk = f.buildDesk(f.deps, {
        workingCopy: () => prepared.promise,
        runBuild: async () => {
          launches++;
          return { ended: new Promise(() => {}), files: () => [], stop: () => {} };
        },
        commitAll: async () => null,
      });
      const starting = desk.build(project, "row");
      await desk.answer("build-stop", { project, step: "row" });
      const read = await desk.answer("build-read", { project });
      prepared.resolve(await f.workingCopy());
      await starting;
      expect({ read, launches }).toMatchObject({ read: { runs: [{ step: "row" }] }, launches: 0 });
    }));

  test("records failed staging and blocks the dependent step", () =>
    scratch(async (path) => {
      const f = await deskFixture(path);
      const finished = Promise.withResolvers<{ outcome: "built"; text: string }>();
      const desk = f.buildDesk(f.deps, {
        workingCopy: f.workingCopy,
        runBuild: async () => ({
          ended: finished.promise,
          files: () => ["seeds.txt"],
          stop: () => {},
        }),
        commitAll: async () => {
          throw new Error("Index is locked.");
        },
      });
      await desk.build(project, "row");
      finished.resolve({ outcome: "built", text: "Seeds are sorted." });
      expect(await f.outcome.promise).toMatchObject({
        outcome: "failed",
        text: expect.stringContaining("Index is locked."),
      });
      await expect(Promise.resolve().then(() => desk.coordinate(project, "later"))).rejects.toThrow(
        "step has changed",
      );
    }));
});

test("stops a builder handle that arrives during cancellation", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    const launching = Promise.withResolvers<void>();
    const launched = Promise.withResolvers<BuildRun>();
    const ended = Promise.withResolvers<{ outcome: "failed"; text: string }>();
    let stops = 0;
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: () => {
        launching.resolve();
        return launched.promise;
      },
      commitAll: async () => null,
    });
    const starting = desk.build(project, "row");
    await launching.promise;
    await desk.answer("build-stop", { project, step: "row", run: f.events.at(-1)?.id });
    launched.resolve({
      ended: ended.promise,
      files: () => [],
      stop: () => {
        stops++;
        ended.resolve({ outcome: "failed", text: "Stopped." });
      },
    });
    await starting;
    expect(stops).toBe(1);
    expect(await desk.answer("build-read", { project })).toMatchObject({ runs: [] });
  }));

test("refuses a stale answer before it changes the chat", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    f.events.push(call("current-run", { kind: "call", by: "session", tool: "build", step: "row" }));
    f.events.push(
      call("question", {
        kind: "call",
        by: "session",
        tool: "built",
        step: "row",
        outcome: "asks",
        text: "Which shelf?",
        files: [],
        run: "current-run",
      }),
    );
    const before = [...f.events];
    const desk = f.buildDesk({ ...f.deps, live: false });
    await expect(
      desk.answer("build-back", {
        project,
        step: "row",
        run: "old-run",
        text: "Use the top shelf.",
      }),
    ).rejects.toThrow("build has changed");
    expect(f.events).toEqual(before);
  }));

test("refuses acceptance while the current build has findings", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    f.events.push(call("current-run", { kind: "call", by: "session", tool: "build", step: "row" }));
    f.events.push(
      call("finished", {
        kind: "call",
        by: "session",
        tool: "built",
        step: "row",
        outcome: "built",
        text: "Shelf sorted.",
        files: [],
        run: "current-run",
        waits: 1,
      }),
    );
    const before = [...f.events];
    const desk = f.buildDesk({ ...f.deps, pages: { ...f.deps.pages, waits: async () => 1 } });
    await expect(
      Promise.resolve().then(() =>
        desk.answer("build-ok", {
          project,
          step: "row",
          run: "current-run",
        }),
      ),
    ).rejects.toThrow("waiting for your answer");
    expect(f.events).toEqual(before);
  }));

test("stale Stop leaves the current builder running", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    let stops = 0;
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => ({
        ended: new Promise(() => {}),
        files: () => [],
        stop: () => {
          stops++;
        },
      }),
      commitAll: async () => null,
    });
    await desk.build(project, "row");
    await expect(
      Promise.resolve().then(() =>
        desk.answer("build-stop", {
          project,
          step: "row",
          run: "old-run",
        }),
      ),
    ).rejects.toThrow("build has changed");
    expect(stops).toBe(0);
  }));

test("keeps a failed save hold after take-back hides the failed run", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    const later = f.events.find((event) => event.id === "later");
    if (later?.kind !== "call" || later.tool !== "step") throw new Error("Missing step");
    f.events[f.events.indexOf(later)] = { ...later, after: [] };
    const finished = Promise.withResolvers<{ outcome: "built"; text: string }>();
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => ({ ended: finished.promise, files: () => [], stop: () => {} }),
      commitAll: async () => {
        throw new Error("Index is locked.");
      },
    });
    await desk.build(project, "row");
    const run = f.events.at(-1)?.id ?? "";
    finished.resolve({ outcome: "built", text: "Seeds sorted." });
    const failed = await f.outcome.promise;
    f.events.push(
      call("taken", {
        kind: "call",
        by: "person",
        tool: "take-back",
        what: { kind: "build", step: "row" },
        plan: "part",
        text: "Sort seeds",
        also: [],
        events: [run, failed.id],
        keep: false,
        branches: [],
      }),
    );
    await expect(desk.coordinate(project, "later")).rejects.toThrow(
      "Git could not save the previous step",
    );
  }));

test("preserves the run when changed approvals prevent a retry", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    f.events.push(call("current-run", { kind: "call", by: "session", tool: "build", step: "row" }));
    f.events.push(
      call("question", {
        kind: "call",
        by: "session",
        tool: "built",
        step: "row",
        outcome: "asks",
        text: "Which shelf?",
        files: [],
        run: "current-run",
      }),
    );
    f.events.push(
      call("new-contract", {
        kind: "call",
        by: "session",
        tool: "contract",
        of: "part",
        lines: [{ text: "Sort seeds and bulbs.", from: [] }],
      }),
    );
    const before = [...f.events];
    const desk = f.buildDesk(f.deps);
    await expect(
      desk.answer("build-back", {
        project,
        step: "row",
        run: "current-run",
        text: "Use the top shelf.",
      }),
    ).rejects.toThrow();
    expect(f.events).toEqual(before);
  }));

test("waits for the saving build before inspecting the chat for take-back", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    const finished = Promise.withResolvers<{ outcome: "built"; text: string }>();
    const saving = Promise.withResolvers<void>();
    const saved = Promise.withResolvers<string>();
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => ({ ended: finished.promise, files: () => [], stop: () => {} }),
      commitAll: async () => {
        saving.resolve();
        return saved.promise;
      },
    });
    await desk.build(project, "row");
    finished.resolve({ outcome: "built", text: "Seeds sorted." });
    await saving.promise;
    const inspected = desk.withIdle(project, async () => f.events.at(-1));
    expect(f.events.at(-1)).toMatchObject({ tool: "build" });
    saved.resolve("shelf-commit");
    expect(await inspected).toMatchObject({ tool: "built", commit: "shelf-commit" });
  }));

test("has no operation that starts a chain of steps, and starts no further step by itself", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    const launches: Array<PromiseWithResolvers<{ outcome: "built"; text: string }>> = [];
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => {
        const finished = Promise.withResolvers<{ outcome: "built"; text: string }>();
        launches.push(finished);
        return { ended: finished.promise, files: () => [], stop: () => {} };
      },
      commitAll: async () => "shelf-commit",
    });
    await desk.build(project, "row");
    launches[0]?.resolve({ outcome: "built", text: "Seeds sorted." });
    await f.outcome.promise;
    for (let turn = 0; turn < 50; turn++) await Promise.resolve();
    expect(launches.length).toBe(1);
    expect(desk.answer("build-start", { project })).toBeUndefined();
  }));

test("the coordinator's answer to a builder is its own call, and builds the step again", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    let launches = 0;
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => {
        launches++;
        return { ended: new Promise(() => {}), files: () => [], stop: () => {} };
      },
      commitAll: async () => null,
    });
    f.events.push(
      call("asked", {
        kind: "call",
        by: "session",
        tool: "built",
        step: "row",
        outcome: "asks",
        text: "Which tray?",
        files: [],
      }),
    );
    await desk.back(project, "row", "The top tray.");
    expect(
      f.events.find((event) => event.kind === "call" && event.tool === "build-back"),
    ).toMatchObject({
      by: "session",
      step: "row",
      text: "The top tray.",
    });
    expect(launches).toBe(1);
  }));

test("the coordinator accepts a look as its own call, with why", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => ({ ended: new Promise(() => {}), files: () => [], stop: () => {} }),
      commitAll: async () => null,
    });
    f.events.push(
      call("done", {
        kind: "call",
        by: "session",
        tool: "built",
        step: "row",
        outcome: "built",
        text: "Sorted.",
        files: [],
        waits: 1,
      }),
    );
    await desk.accept(project, "row", "The tests pass.");
    expect(f.events.at(-1)).toMatchObject({
      by: "session",
      tool: "step-ok",
      step: "row",
      why: "The tests pass.",
    });
  }));

test("stops the builders of one plan and notes each stop", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => ({ ended: new Promise(() => {}), files: () => [], stop: () => {} }),
      commitAll: async () => null,
    });
    await desk.build(project, "row");
    await desk.answer("build-stop", { project, of: "elsewhere" });
    expect(f.events.some((event) => event.kind === "call" && event.tool === "build-stop")).toBe(
      false,
    );
    await desk.answer("build-stop", { project, of: "part" });
    expect(f.events.at(-1)).toMatchObject({
      tool: "build-stop",
      step: "row",
      by: "person",
      all: true,
    });
  }));

test("Run again after a take-back builds a step of a paused part, and the coordinator is refused", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    f.events.push(call("paused", { kind: "call", by: "person", tool: "run-pause", part: "part" }));
    let launches = 0;
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => {
        launches++;
        return { ended: new Promise(() => {}), files: () => [], stop: () => {} };
      },
      commitAll: async () => null,
    });
    await expect(desk.coordinate(project, "row")).rejects.toThrow("paused");
    await desk.build(project, "row");
    expect(launches).toBe(1);
  }));

test("a builder that fails to start is noted as never started", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => {
        throw new Error("No room.");
      },
      commitAll: async () => null,
    });
    await expect(desk.build(project, "row")).rejects.toThrow("No room.");
    expect(f.events.at(-1)).toMatchObject({ tool: "built", outcome: "failed", unstarted: true });
  }));

test("a step started as the last one is noted waits for the part's slot instead of being refused", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    const launches: Array<PromiseWithResolvers<{ outcome: "built"; text: string }>> = [];
    let again: Promise<void> | undefined;
    const desk = f.buildDesk(
      {
        ...f.deps,
        note: (key, event) => {
          f.deps.note(key, event);
          if (event.kind === "call" && event.tool === "built" && again === undefined)
            again = desk.coordinate(project, "later");
        },
      },
      {
        workingCopy: f.workingCopy,
        runBuild: async () => {
          const finished = Promise.withResolvers<{ outcome: "built"; text: string }>();
          launches.push(finished);
          return { ended: finished.promise, files: () => [], stop: () => {} };
        },
        commitAll: async () => "shelf-commit",
      },
    );
    await desk.build(project, "row");
    launches[0]?.resolve({ outcome: "built", text: "Seeds sorted." });
    await f.outcome.promise;
    await again;
    expect(launches.length).toBe(2);
  }));

test("the coordinator's start of the next step waits for the merge her look began", () =>
  scratch(async (path) => {
    const f = await deskFixture(path);
    const merge = Promise.withResolvers<void>();
    let launches = 0;
    const desk = f.buildDesk(f.deps, {
      workingCopy: f.workingCopy,
      runBuild: async () => {
        launches++;
        return { ended: new Promise(() => {}), files: () => [], stop: () => {} };
      },
      commitAll: async () => null,
      mergeIfDone: () => merge.promise,
    });
    f.events.push(
      call("done", {
        kind: "call",
        by: "session",
        tool: "built",
        step: "row",
        outcome: "built",
        text: "Sorted.",
        files: [],
        waits: 1,
      }),
    );
    const accepting = desk.answer("build-ok", { project, step: "row" });
    const starting = desk.coordinate(project, "later");
    await new Promise((done) => setImmediate(done));
    expect(launches).toBe(0);
    merge.resolve();
    await accepting;
    await starting;
    expect(launches).toBe(1);
  }));
