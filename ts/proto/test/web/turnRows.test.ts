import { expect, test } from "bun:test";
import { ROUND_TOOLS } from "../../server/chats/roundTools.ts";
import { SESSION_TOOLS } from "../../server/chats/toolList.ts";
import { turnRows } from "../../web/screens/chat/turnRows.ts";
import { callDone } from "../../web/screens/chat/turnWords.ts";

test("every call of a session has words of its own in a turn's list", () => {
  const unnamed = [...SESSION_TOOLS, ...ROUND_TOOLS]
    .map((tool) => tool.name)
    .filter((name) => callDone(name) === "Took a step");
  expect(unnamed).toEqual([]);
});

test("counts questions asked in a talk in plain words", () => {
  expect(callDone("talk-ask")).toBe("Asked you a question");
});

const at = (second: number) => `2026-12-05T10:00:${String(second).padStart(2, "0")}.000Z`;

test("says which thing each call was about, while it runs and once it is done", () => {
  const rows = turnRows(
    {
      since: at(0),
      steps: [
        { kind: "show", target: "d-seed01", from: at(0), to: at(2) },
        { kind: "show", target: "d-seed02", from: at(2), to: at(3) },
        { kind: "chat-read", from: at(3), to: at(4) },
        { kind: "file-read", target: "src/shelf.ts", from: at(4) },
      ],
    },
    "Working",
    Date.parse(at(6)),
  );
  expect(rows.map(({ text, targets }) => [text, targets])).toEqual([
    ["Read records", ["d-seed01", "d-seed02"]],
    ["Read the chat", []],
    ["Reading file", ["src/shelf.ts"]],
  ]);
});

test("keeps the counted words where a call names nothing", () => {
  const rows = turnRows(
    {
      since: at(0),
      steps: [
        { kind: "show", from: at(0), to: at(1) },
        { kind: "show", from: at(1), to: at(2) },
      ],
    },
    "Working",
    Date.parse(at(3)),
  );
  expect(rows[0]?.text).toBe("Read 2 records");
});
