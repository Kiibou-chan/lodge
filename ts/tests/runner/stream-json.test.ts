import { expect, test } from "bun:test";
import { streamEvent, userMessage } from "#runner";

test("result_event_gives_its_text", () => {
  const line = JSON.stringify({
    type: "result",
    subtype: "success",
    is_error: false,
    result: "a reply\nover two lines",
    session_id: "0000",
  });
  expect(streamEvent(line)).toEqual({ kind: "result", text: "a reply\nover two lines" });
});
test("result_event_without_text_ends_the_turn_with_empty_text", () => {
  expect(streamEvent('{"type":"result","subtype":"error_max_turns","is_error":true}')).toEqual({
    kind: "result",
    text: "",
  });
});
test("result_event_with_a_text_not_a_string_has_empty_text", () => {
  expect(streamEvent('{"type":"result","result":42}')).toEqual({ kind: "result", text: "" });
});
test.each([
  ['{"type":"assistant","message":{"content":[{"type":"text","text":"partial"}]}}'],
  ['{"type":"system","subtype":"init"}'],
  ['{"type":"result","res'],
  ["not json"],
  [""],
  ["[]"],
  ["null"],
  ['"result"'],
  ['{"type":["result"],"result":"x"}'],
])("other_lines_are_other %p", (line) => {
  expect(streamEvent(line)).toEqual({ kind: "other" });
});
test("user_message_is_one_json_line", () => {
  const text = 'lodge line\nthe brief, with "quotes" and a\nnewline';
  const line = userMessage(text);
  expect(line).not.toContain("\n");
  expect(JSON.parse(line)).toEqual({
    type: "user",
    message: { role: "user", content: [{ type: "text", text }] },
  });
});
test("user_message_escapes_carriage_returns", () => {
  expect(userMessage("a\rb\r\n")).not.toMatch(/[\n\r]/u);
});
