import { afterAll, afterEach, beforeAll, describe, expect, type Mock, spyOn, test } from "bun:test";
import { runTurn } from "../../server/chats/runner.ts";

const spawned: string[][] = [];
let spawn: Mock<typeof Bun.spawn>;
beforeAll(() => {
  spawn = spyOn(Bun, "spawn").mockImplementation(((command: string[]) => {
    spawned.push(command);
    return {
      stdout: new Response("").body,
      stderr: new Response("").body,
      exited: Promise.resolve(0),
      kill: () => undefined,
    };
  }) as unknown as typeof Bun.spawn);
});
afterAll(() => spawn.mockRestore());
afterEach(() => {
  spawned.length = 0;
});

const settings = { more: "", files: false, list: false, thread: "shelf" };
const resumes = (command: string[] | undefined) => command?.includes("--resume") === true;

describe("a turn of a plan's session", () => {
  test("resumes the turn before it only where that turn ran in the same step", async () => {
    const first = await runTurn("garden", [], null, { ...settings, step: "contract" });
    await first.ended;
    const mark = {
      conversation: first.conversation,
      rules: first.rules,
      step: "contract",
    } as const;
    const same = await runTurn("garden", [], mark, { ...settings, step: "contract" });
    await same.ended;
    const next = await runTurn("garden", [], mark, { ...settings, step: "plan" });
    await next.ended;
    expect([resumes(spawned[0]), resumes(spawned[1]), resumes(spawned[2])]).toEqual([
      false,
      true,
      false,
    ]);
    expect(same.resumed).toBe(true);
    expect(next.resumed).toBe(false);
    expect(next.prompt).toContain("this planning is not: what stands of it is below");
  });

  test("starts anew after a turn from before turns kept their step", async () => {
    const old = {
      conversation: "c-old",
      rules: (await runTurn("garden", [], null, settings)).rules,
    };
    const turn = await runTurn("garden", [], old, { ...settings, step: "shape" });
    await turn.ended;
    expect(turn.resumed).toBe(false);
  });
});
