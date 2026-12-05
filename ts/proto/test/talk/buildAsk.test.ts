import { describe, expect, test } from "bun:test";
import { threadOf } from "../../server/chats/log.ts";
import { takeAnswer } from "../../server/talk/answers.ts";
import { talkCall } from "../../server/talk/calls.ts";
import { buildThread } from "../../shared/building.ts";
import { talkOf } from "../../shared/talk.ts";
import { gardenPlan } from "../shared/garden.ts";

const ways = [
  { text: "The top tray", means: "Seeds are easy to reach." },
  { text: "The bottom tray", means: "Seeds stay cool." },
];
const ask = {
  tool: "talk-ask",
  key: "tray",
  area: "Shelf",
  text: "Which tray holds the sorted seeds?",
  ways,
  assumed: 0,
};

describe("the coordinator asks her in the build chat", () => {
  test("a question with ways stands as a card of the build chat, apart from the plan's talks", () => {
    const { log, part } = gardenPlan();
    const build = threadOf(log, buildThread(part));
    talkCall(build, ask);
    const talk = talkOf(log.events, buildThread(part), "build");
    expect(talk.asked).toMatchObject([{ key: "tray", ways, assumed: 0, answered: false }]);
    expect(talkOf(log.events, part, "plan").asked).toEqual([]);
    expect(log.events.at(-1)).toMatchObject({ thread: buildThread(part) });
  });

  test("only the question is the coordinator's, not the rest of a talk", () => {
    const { log, part } = gardenPlan();
    const build = threadOf(log, buildThread(part));
    expect(() => talkCall(build, { tool: "talk-say", text: "x", toAsk: [] })).toThrow("build chat");
  });

  test("her answer is put in the build chat and starts the coordinator's turn", async () => {
    const { log, part } = gardenPlan();
    const build = threadOf(log, buildThread(part));
    talkCall(build, ask);
    const heard: { event: unknown; text: string }[] = [];
    await takeAnswer(build, { key: "tray", way: 1 }, async (_log, event, text) => {
      heard.push({ event, text });
      return {};
    });
    expect(heard).toEqual([
      {
        event: {
          kind: "call",
          by: "person",
          tool: "talk-answer",
          of: buildThread(part),
          task: "build",
          key: "tray",
          text: "The bottom tray",
          way: 1,
        },
        text: "The bottom tray",
      },
    ]);
  });
});
