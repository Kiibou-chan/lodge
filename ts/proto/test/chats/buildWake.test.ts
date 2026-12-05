import { describe, expect, test } from "bun:test";
import { chatDesk } from "../../server/chats/desk.ts";
import type { Turn } from "../../server/chats/runner.ts";
import { buildThread } from "../../shared/building.ts";
import { gardenPlan } from "../shared/garden.ts";
import { seeder } from "./fixtures.ts";

const session = { kind: "call", by: "session" } as const;
const person = { kind: "call", by: "person" } as const;

function coordinatorDesk() {
  const { log, part, sort, label } = gardenPlan();
  const started: { thread: string | null; note: string; input: number }[] = [];
  const ends: PromiseWithResolvers<string | null>[] = [];
  const chats = chatDesk(
    {
      seeders: new Map([[log.project, seeder()]]),
      create: async () => seeder(),
      rename: () => {},
      label: () => undefined,
      rows: {
        prepare: async () => {},
        take: async () => ({}),
        put: async () => {},
        move: async () => {},
      },
      keep: { all: async () => [], drop: async () => {}, save: async () => {} },
      person: async () => null,
      runTurn: async (_project, input, _from, _heard, note, thread) => {
        started.push({ thread, note, input: input.length });
        const ended = Promise.withResolvers<string | null>();
        ends.push(ended);
        return {
          ended: ended.promise,
          stop() {},
          conversation: `c${started.length}`,
          rules: "r",
          instructions: "",
          prompt: "",
          resumed: false,
          ran: { model: "test", effort: null },
        } satisfies Turn;
      },
    },
    [log],
  );
  const settle = async () => {
    for (let at = 0; at < 50; at += 1) await Promise.resolve();
  };
  return { chats, log, part, sort, label, started, ends, settle, project: log.project };
}

describe("the coordinator wakes on what builders do", () => {
  test("a builder that ends starts a turn of the build chat with the note", async () => {
    const f = coordinatorDesk();
    await f.chats.answer("chat-build-start", { project: f.project, of: f.part });
    await f.settle();
    expect(f.started.map((turn) => turn.thread)).toEqual([buildThread(f.part)]);
    f.ends[0]?.resolve(null);
    await f.settle();
    f.chats.note(f.project, { ...session, tool: "build", step: f.sort });
    f.chats.note(f.project, {
      ...session,
      tool: "built",
      step: f.sort,
      outcome: "asks",
      text: "Which tray?",
      files: [],
    });
    await f.settle();
    expect(f.started.map((turn) => turn.thread)).toEqual([
      buildThread(f.part),
      buildThread(f.part),
    ]);
    expect(f.started[1]?.note).toContain("Sort seeds: the builder asks: Which tray?");
  });

  test("while a turn runs, what happens waits for the next one and starts it once", async () => {
    const f = coordinatorDesk();
    await f.chats.answer("chat-build-start", { project: f.project, of: f.part });
    await f.settle();
    f.chats.note(f.project, {
      ...session,
      tool: "built",
      step: f.sort,
      outcome: "built",
      text: "Done.",
      files: [],
    });
    f.chats.note(f.project, { ...person, tool: "build-stop", step: f.label });
    await f.settle();
    expect(f.started.length).toBe(1);
    f.ends[0]?.resolve(null);
    await f.settle();
    expect(f.started.length).toBe(2);
    f.ends[1]?.resolve(null);
    await f.settle();
    expect(f.started.length).toBe(2);
  });

  test("nothing starts before the build was started, or for what did not end a builder", async () => {
    const f = coordinatorDesk();
    f.chats.note(f.project, {
      ...session,
      tool: "built",
      step: f.sort,
      outcome: "built",
      text: "Done.",
      files: [],
    });
    await f.settle();
    expect(f.started).toEqual([]);
    await f.chats.answer("chat-build-start", { project: f.project, of: f.part });
    await f.settle();
    f.ends[0]?.resolve(null);
    await f.settle();
    f.chats.note(f.project, { ...person, tool: "build-back", step: f.sort, text: "Again." });
    f.chats.note(f.project, { ...session, tool: "build", step: f.sort });
    await f.settle();
    expect(f.started.length).toBe(1);
  });

  test("her look starts a turn, so the build goes on after it", async () => {
    const f = coordinatorDesk();
    await f.chats.answer("chat-build-start", { project: f.project, of: f.part });
    await f.settle();
    f.ends[0]?.resolve(null);
    await f.settle();
    f.chats.note(f.project, { ...person, tool: "step-ok", step: f.sort });
    await f.settle();
    expect(f.started.length).toBe(2);
  });

  test("Stop building stops the turn and the builders, and starts no new turn", async () => {
    const f = coordinatorDesk();
    await f.chats.answer("chat-build-start", { project: f.project, of: f.part });
    await f.settle();
    await f.chats.answer("chat-stop", { project: f.project, thread: buildThread(f.part) });
    f.chats.note(f.project, { ...person, tool: "build-stop", step: f.sort, all: true });
    await f.settle();
    expect(f.started.length).toBe(1);
  });

  test("a start that failed is not told to the coordinator that has just been refused", async () => {
    const f = coordinatorDesk();
    await f.chats.answer("chat-build-start", { project: f.project, of: f.part });
    await f.settle();
    f.ends[0]?.resolve(null);
    await f.settle();
    f.chats.note(f.project, {
      ...session,
      tool: "built",
      step: f.sort,
      outcome: "failed",
      text: "No folder.",
      files: [],
      unstarted: true,
    });
    await f.settle();
    expect(f.started.length).toBe(1);
  });
});
