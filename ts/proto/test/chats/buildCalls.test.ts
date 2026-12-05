import { describe, expect, test } from "bun:test";
import { type BuildHands, buildCall } from "../../server/chats/buildCalls.ts";
import { threadOf } from "../../server/chats/log.ts";
import { buildThread } from "../../shared/building.ts";
import { gardenPlan } from "../shared/garden.ts";

const session = { kind: "call", by: "session" } as const;

function coordinator(without = false) {
  const { log, part, sort, label } = gardenPlan();
  const done: string[] = [];
  const hands: BuildHands = {
    build: async (_project, step) => void done.push(`build ${step}`),
    back: async (_project, step, text) => void done.push(`back ${step}: ${text}`),
    accept: async (_project, step, why) => void done.push(`accept ${step}: ${why}`),
    without: () => without,
  };
  const build = threadOf(log, buildThread(part));
  const call = (body: Record<string, unknown>) => buildCall(build, body, hands);
  return { log, part, build, call, done, sort, label };
}

describe("the coordinator's calls", () => {
  test("build-steps says how each step stands and whether the build runs without her", async () => {
    const { call, sort, label } = coordinator(true);
    const read = (await call({ tool: "build-steps" })) as {
      without: boolean;
      steps: { id: string; state: string; waitsFor: string | null }[];
    };
    expect(read.without).toBe(true);
    expect(read.steps.map((step) => [step.id, step.state, step.waitsFor])).toEqual([
      [sort, "ready", null],
      [label, "waits", "Sort seeds"],
    ]);
  });

  test("build-step starts a ready step and refuses one that waits", async () => {
    const { call, done, sort, label } = coordinator();
    await call({ tool: "build-step", step: sort });
    expect(done).toEqual([`build ${sort}`]);
    expect(await call({ tool: "build-step", step: label })).toMatchObject({
      error: expect.stringContaining("waits"),
    });
    expect(await call({ tool: "build-step", step: "elsewhere" })).toMatchObject({
      error: expect.stringContaining("not a step of this plan"),
    });
    expect(done).toEqual([`build ${sort}`]);
  });

  test("build-answer answers a question the coordinator has, and not one it passed on", async () => {
    const { build, log, call, done, sort } = coordinator();
    expect(await call({ tool: "build-answer", step: sort, text: "Top tray." })).toMatchObject({
      error: expect.stringContaining("not been built yet"),
    });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "asks",
      text: "Which tray?",
      files: [],
    });
    await call({ tool: "build-answer", step: sort, text: "Top tray." });
    expect(done).toEqual([`back ${sort}: Top tray.`]);
    log.put({ ...session, tool: "built", step: sort, outcome: "asks", text: "Which?", files: [] });
    await call({ tool: "build-pass", step: sort, text: "It changes the shelf." });
    expect(build.events.at(-1)).toMatchObject({ tool: "build-pass", step: sort, by: "session" });
    expect(await call({ tool: "build-answer", step: sort, text: "Top." })).toMatchObject({
      error: expect.stringContaining("passed"),
    });
    expect(done).toEqual([`back ${sort}: Top tray.`]);
  });

  test("build-accept needs the build to run without her, and a step that waits for a look", async () => {
    const asked = coordinator(false);
    asked.log.put({
      ...session,
      tool: "built",
      step: asked.sort,
      outcome: "built",
      text: "Done.",
      files: [],
      waits: 1,
    });
    expect(
      await asked.call({ tool: "build-accept", step: asked.sort, why: "Tests pass." }),
    ).toMatchObject({ error: expect.stringContaining("waits for the author's look") });
    expect(asked.done).toEqual([]);

    const free = coordinator(true);
    expect(
      await free.call({ tool: "build-accept", step: free.sort, why: "Tests pass." }),
    ).toMatchObject({ error: expect.stringContaining("does not wait for a look") });
    free.log.put({
      ...session,
      tool: "built",
      step: free.sort,
      outcome: "built",
      text: "Done.",
      files: [],
      waits: 1,
    });
    await free.call({ tool: "build-accept", step: free.sort, why: "Tests pass." });
    expect(free.done).toEqual([`accept ${free.sort}: Tests pass.`]);
  });

  test("no card for her is raised in a build that runs without her", async () => {
    const free = coordinator(true);
    expect(await free.call({ tool: "talk-ask", key: "tray" })).toMatchObject({
      error: expect.stringContaining("without the author"),
    });
    expect(
      free.build.events.some((event) => event.kind === "call" && event.tool === "talk-ask"),
    ).toBe(false);
    expect(coordinator(false).call({ tool: "talk-ask", key: "tray" })).toBeUndefined();
  });

  test("build-answer sends a step that waits for a look back, and one that failed", async () => {
    const { log, call, done, sort } = coordinator();
    expect(await call({ tool: "build-answer", step: sort, text: "Again." })).toMatchObject({
      error: expect.stringContaining("not been built yet"),
    });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "built",
      text: "Done.",
      files: [],
      waits: 1,
    });
    await call({ tool: "build-answer", step: sort, text: "Move the label." });
    log.put({ ...session, tool: "build-back", step: sort, text: "Move the label." });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "failed",
      text: "Crashed.",
      files: [],
    });
    await call({ tool: "build-answer", step: sort, text: "Try again." });
    expect(done).toEqual([`back ${sort}: Move the label.`, `back ${sort}: Try again.`]);
  });

  test("build-pass is refused in a build that runs without her, with the words of talk-ask", async () => {
    const free = coordinator(true);
    free.log.put({
      ...session,
      tool: "built",
      step: free.sort,
      outcome: "asks",
      text: "Which?",
      files: [],
    });
    const refusal = await free.call({ tool: "build-pass", step: free.sort, text: "Hers." });
    expect(refusal).toEqual(await free.call({ tool: "talk-ask", key: "tray" }));
    expect(
      free.build.events.some((event) => event.kind === "call" && event.tool === "build-pass"),
    ).toBe(false);
  });

  test("build-steps lists the merge of a part that stopped", async () => {
    const { log, part, call } = coordinator();
    log.put({
      ...session,
      tool: "merge",
      part,
      branch: "lodge/seed-shelf",
      outcome: "conflict",
      text: "CONFLICT in shelf.txt",
      files: ["shelf.txt"],
    });
    expect(await call({ tool: "build-steps" })).toMatchObject({
      merges: [{ part, name: "Seed shelf", outcome: "conflict" }],
    });
  });

  test("other tools are not its to answer", () => {
    const { call } = coordinator();
    expect(call({ tool: "add" })).toBeUndefined();
  });
});
