import { describe, expect, test } from "bun:test";
import { talkCall } from "../../server/talk/calls.ts";
import { garden } from "../chats/fixtures.ts";

const say = { text: "Which colour?", toAsk: ["Colour"] };

describe("what a session is told when a talk call is refused", () => {
  test("a call for a task that is not the current one names the current one", () => {
    const { bed } = garden();
    const call = () => talkCall(bed, { tool: "talk-say", of: bed.thread, task: "shape", ...say });
    expect(call).toThrow('the talk of the current task, "contract": set "task" to it');
  });

  test("a tool that a talk does not have names the tools it has", () => {
    const { bed } = garden();
    const call = () => talkCall(bed, { tool: "talk-nothing", of: bed.thread, task: "contract" });
    expect(call).toThrow("use talk-areas, talk-settle, talk-ask, talk-later, talk-withdraw");
  });

  test("a say while the last exchange is unanswered says to end the turn", () => {
    const { bed } = garden();
    const first = () =>
      talkCall(bed, { tool: "talk-say", of: bed.thread, task: "contract", ...say });
    first();
    expect(first).toThrow("end your turn after your reply");
  });
});
