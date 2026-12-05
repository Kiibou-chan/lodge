import { expect, test } from "bun:test";
import { ROUND_TOOLS } from "../../server/chats/roundTools.ts";
import { SESSION_TOOLS } from "../../server/chats/toolList.ts";
import { callDone } from "../../web/screens/chat/turnRows.ts";

test("every call of a session has words of its own in a turn's list", () => {
  const unnamed = [...SESSION_TOOLS, ...ROUND_TOOLS]
    .map((tool) => tool.name)
    .filter((name) => callDone(name) === "Took a step");
  expect(unnamed).toEqual([]);
});

test("counts questions asked in a talk in plain words", () => {
  expect(callDone("talk-ask")).toBe("Asked you a question");
});
