import { expect, test } from "bun:test";
import { startServer, TASK } from "./move-starts-support.ts";

for (const reenter of [true, false]) {
  test(`an accepted offer cannot launch for an entry left while acceptance was pending (${reenter ? "reentered" : "left"})`, async () => {
    const w = await startServer("suggest");
    await w.connect();
    await w.move();
    const [item] = await w.options.startItems.open("work");
    const start = w.options.runs.start.bind(w.options.runs);
    let resume!: () => void;
    const paused = new Promise<void>((r) => {
      resume = r;
    });
    let arrived!: () => void;
    const reached = new Promise<void>((r) => {
      arrived = r;
    });
    w.options.runs.start = async (...args) => {
      arrived();
      await paused;
      return start(...args);
    };
    const acceptance = w.call("start-accept", { item: item?.id, seen: Number.MAX_SAFE_INTEGER });
    await reached;
    const back = w.call("back", { task: TASK, target: "build", reason: "Revise it" });
    for (let i = 0; i < 100; i++) {
      if ((await w.workflow.positions.of("work", TASK))?.step === "build") break;
      await new Promise<void>((r) => setImmediate(r));
    }
    expect((await w.workflow.positions.of("work", TASK))?.step).toBe("build");
    const forward = reenter ? w.move() : Promise.resolve();
    for (let i = 0; i < 100; i++) {
      if (!reenter || (await w.workflow.positions.of("work", TASK))?.step === "review") break;
      await new Promise<void>((r) => setImmediate(r));
    }
    const position = await w.workflow.positions.of("work", TASK);
    expect(position?.entry).toBe(2);
    resume();
    const answer = await acceptance;
    await back;
    await forward;
    expect(
      (await w.options.runs.runs("work")).filter((r) => r.place?.entry === 1 && !r.ended),
    ).toHaveLength(0);
    expect(answer).toMatchObject({
      error: {
        kind: "conflict",
        message: "the task has moved since this start was offered; dismiss it",
      },
    });
    expect(await w.options.runs.runs("work")).toHaveLength(0);
    expect(w.received).toHaveLength(0);
    expect(await w.options.startItems.open("work")).toMatchObject(reenter ? [{ entry: 2 }] : []);
  });
}
