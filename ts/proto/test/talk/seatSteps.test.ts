import { afterAll, beforeAll, describe, expect, type Mock, spyOn, test } from "bun:test";
import { seatClaude, seatKey } from "../../server/talk/seat.ts";

const spawned: string[][] = [];
let spawn: Mock<typeof Bun.spawn>;
beforeAll(() => {
  spawn = spyOn(Bun, "spawn").mockImplementation(((command: string[]) => {
    spawned.push(command);
    return {
      stdout: new Response("An answer.").body,
      stderr: new Response("").body,
      exited: Promise.resolve(0),
      kill: () => undefined,
    };
  }) as unknown as typeof Bun.spawn);
});
afterAll(() => spawn.mockRestore());

const promptOf = (command: string[] | undefined) => command?.[command.indexOf("--print") + 1] ?? "";

describe("the session in the author's seat", () => {
  test("keeps one conversation for each plan and step, each starting with the brief as it then stands", async () => {
    const seat = seatClaude();
    const contract = seatKey("garden#shelf", "contract");
    await seat(contract, "rules", "Brief one", "Q1");
    await seat(contract, "rules", "Brief two", "Q2");
    await seat(seatKey("garden#shelf", "plan"), "rules", "Brief three", "Q3");
    await seat(seatKey("garden#orchard", "contract"), "rules", "Brief four", "Q4");
    const resumed = spawned.map((command) => command.includes("--resume"));
    expect(resumed).toEqual([false, true, false, false]);
    expect(promptOf(spawned[0])).toContain("Brief one");
    expect(promptOf(spawned[1])).not.toContain("Brief");
    expect(promptOf(spawned[2])).toContain("Brief three");
    expect(promptOf(spawned[3])).toContain("Brief four");
  });
});
