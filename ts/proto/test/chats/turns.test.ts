import { describe, expect, test } from "bun:test";
import { credentials } from "../../server/chats/turnCredential.ts";
import { chatTurns } from "../../server/chats/turns.ts";
import { garden, seeder, turn } from "./fixtures.ts";

describe("real chat turns", () => {
  test("a restarted planning turn receives only visible input and marks the raw cursor", async () => {
    const { bed } = garden();
    const earlier = bed.put({ kind: "message", by: "person", text: "Sort the seeds" });
    bed.turns.push({ upTo: bed.events.length, conversation: earlier.id });
    const hidden = bed.put({ kind: "message", by: "person", text: "Paint the trays" });
    const answer = bed.put({
      kind: "call",
      by: "person",
      tool: "respond",
      answers: [{ point: "colour", text: "Blue" }],
    });
    const takeBack = bed.put({
      kind: "call",
      by: "person",
      tool: "take-back",
      what: { kind: "rewind", thread: bed.thread ?? "", from: hidden.id },
      plan: bed.thread ?? "",
      text: "Take back the paint plan",
      also: [],
      events: [hidden.id, answer.id],
      keep: true,
      branches: [],
    }).id;
    const latest = bed.put({ kind: "message", by: "person", text: "Label the trays" });
    const input = Promise.withResolvers<readonly string[]>();
    const over = Promise.withResolvers<void>();
    const turns = chatTurns({
      seeders: new Map([[bed.project, seeder()]]),
      runTurn: async (_project, events) => {
        input.resolve(events.map((event) => event.id));
        return turn(Promise.resolve(null));
      },
      over: () => over.resolve(),
    });
    turns.start(bed, "");
    await over.promise;
    expect(await input.promise).toEqual([takeBack, latest.id]);
    expect(bed.turns.at(-1)?.upTo).toBe(bed.events.indexOf(latest) + 1);
  });

  test("a turn is started in the step the plan is in and keeps it in its mark", async () => {
    const { bed } = garden();
    const steps: (string | undefined)[] = [];
    const run = async () => {
      const over = Promise.withResolvers<void>();
      const turns = chatTurns({
        seeders: new Map([[bed.project, seeder()]]),
        runTurn: async (_project, _input, _from, _heard, _note, _thread, step) => {
          steps.push(step);
          return turn(Promise.resolve(null));
        },
        over: () => over.resolve(),
      });
      turns.start(bed, "");
      await over.promise;
    };
    bed.put({ kind: "message", by: "person", text: "Begin" });
    await run();
    const proposal = bed.put({
      kind: "call",
      by: "session",
      tool: "propose",
      operation: "contract",
      value: bed.thread,
      title: "Contract",
      text: "",
    });
    bed.put({
      kind: "call",
      by: "person",
      tool: "answer",
      proposal: proposal.id,
      accept: true,
      made: null,
    });
    bed.put({ kind: "message", by: "person", text: "Go on" });
    await run();
    bed.put({ kind: "message", by: "person", step: "contract", text: "One more thing" });
    await run();
    expect(steps).toEqual(["contract", "plan", "contract"]);
    expect(bed.turns.map((mark) => mark.step)).toEqual(["contract", "plan", "contract"]);
  });

  test("a turn continues the last turn of its own step, not the last turn of another", async () => {
    const { bed } = garden();
    const froms: (string | null)[] = [];
    let count = 0;
    const run = async () => {
      const over = Promise.withResolvers<void>();
      const turns = chatTurns({
        seeders: new Map([[bed.project, seeder()]]),
        runTurn: async (_project, _input, from) => {
          froms.push(from?.conversation ?? null);
          return { ...turn(Promise.resolve(null)), conversation: `turn-${++count}` };
        },
        over: () => over.resolve(),
      });
      turns.start(bed, "");
      await over.promise;
    };
    bed.put({ kind: "message", by: "person", text: "Begin" });
    await run();
    const proposal = bed.put({
      kind: "call",
      by: "session",
      tool: "propose",
      operation: "contract",
      value: bed.thread,
      title: "Contract",
      text: "",
    });
    bed.put({
      kind: "call",
      by: "person",
      tool: "answer",
      proposal: proposal.id,
      accept: true,
      made: null,
    });
    bed.put({ kind: "message", by: "person", text: "Go on" });
    await run();
    bed.put({ kind: "message", by: "person", step: "contract", text: "One more thing" });
    await run();
    bed.put({ kind: "message", by: "person", text: "Back to the steps" });
    await run();
    expect(froms).toEqual([null, "turn-1", "turn-1", "turn-2"]);
  });

  test("a spawn rejection clears Working, reports the failure, and finishes the turn", async () => {
    const { bed } = garden();
    let finished = false;
    const turns = chatTurns({
      seeders: new Map([[bed.project, seeder()]]),
      runTurn: async () => {
        throw new Error("ENOENT");
      },
      over: () => {
        finished = true;
      },
    });
    turns.start(bed, "");
    await Promise.resolve();
    expect(turns.status(bed.key)).toBeUndefined();
    expect(finished).toBe(true);
    expect(bed.events.at(-1)).toMatchObject({
      kind: "message",
      text: expect.stringContaining("could not start"),
    });
  });
  test("a credential is scoped to its project, chat, and advertised tools and expires on stop", async () => {
    const { bed, shelf } = garden();
    const ended = Promise.withResolvers<string | null>();
    const started = Promise.withResolvers<string | undefined>();
    const turns = chatTurns({
      seeders: new Map([[bed.project, seeder()]]),
      runTurn: async () => {
        const credential = credentials.getStore();
        credential?.tools.add("say");
        started.resolve(credential?.secret);
        return { ...turn(ended.promise), stop: () => ended.resolve(null) };
      },
    });
    turns.start(bed, "");
    const secret = await started.promise;
    await Promise.resolve();
    expect(secret).toBeString();
    expect(turns.credentialRefusal(bed, secret, "say")).toBeNull();
    expect(turns.credentialRefusal(bed, secret, "step")).toContain(
      "`step` is not a tool of this turn. The tools of this turn are: say.",
    );
    expect(turns.credentialRefusal(shelf, secret, "say")).toContain(
      "Use the credential you were given for this turn with each call.",
    );
    expect(turns.credentialRefusal({ ...bed, project: "orchard" }, secret, "say")).toContain(
      "credential",
    );
    expect(turns.halt(bed)).toBe(true);
    expect(turns.credentialRefusal(bed, secret, "say")).toContain("credential");
  });
});
