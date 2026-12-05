import { describe, expect, test } from "bun:test";
import { sessionCall } from "../../server/chats/session.ts";
import { sessionTools } from "../../server/chats/tools.ts";
import { garden, propose, seeder } from "./fixtures.ts";

describe("withdraw-proposal", () => {
  test("cannot withdraw a standalone task proposal in the project chat", async () => {
    const { log, bed } = garden();
    const proposal = propose(log, "task-new");
    await expect(
      sessionCall(sessionTools(seeder(), bed), bed, { tool: "withdraw-proposal", proposal }),
    ).rejects.toThrow("no proposed");
  });
  test("cannot withdraw an unanswered contract proposal in another plan chat", async () => {
    const { bed, shelf } = garden();
    const proposal = propose(shelf, "contract");
    await expect(
      sessionCall(sessionTools(seeder(), bed), bed, { tool: "withdraw-proposal", proposal }),
    ).rejects.toThrow("no proposed");
  });
  test("takes back an unanswered contract in its own planning chat", async () => {
    const { bed } = garden();
    const proposal = propose(bed, "contract");
    await sessionCall(sessionTools(seeder(), bed), bed, { tool: "withdraw-proposal", proposal });
    expect(bed.events.at(-1)).toMatchObject({ tool: "retract", proposal, thread: bed.thread });
  });
});
