import { describe, expect, test } from "bun:test";
import { talkCall } from "../../server/talk/calls.ts";
import { talkDesk } from "../../server/talk/desk.ts";
import { seatKey } from "../../server/talk/seat.ts";
import { approveContract, garden, seeder } from "../chats/fixtures.ts";

describe("the seat in a plan's talks", () => {
  test("answers each task under a key of its own", async () => {
    const { bed } = garden();
    const of = bed.thread ?? "";
    const keys: string[] = [];
    const desk = talkDesk({
      seeders: new Map([[bed.project, seeder()]]),
      label: () => undefined,
      seat: async (key) => {
        keys.push(key);
        return "Blue.";
      },
      busy: () => false,
      start: () => undefined,
    });
    talkCall(bed, { tool: "talk-say", of, task: "contract", text: "Which colour?", toAsk: [] });
    await desk.after(bed);
    approveContract(bed);
    talkCall(bed, { tool: "talk-say", of, task: "plan", text: "Which order?", toAsk: [] });
    await desk.after(bed);
    expect(keys).toEqual([seatKey(bed.key, "contract"), seatKey(bed.key, "plan")]);
    expect(new Set(keys).size).toBe(2);
  });
});
