import { expect, test } from "bun:test";
import { plain, splitLines } from "#runner";

test("lines_split_on_newline_and_crlf", () => {
  const split = splitLines();
  expect(split("one\ntwo\r\nthree\n")).toEqual(["one", "two", "three"]);
});
test("partial_line_waits_for_the_next_chunk", () => {
  const split = splitLines();
  expect(split('{"type":"res')).toEqual([]);
  expect(split('ult"}\n{"a"')).toEqual(['{"type":"result"}']);
  expect(split(":1}\n")).toEqual(['{"a":1}']);
});
test("crlf_split_across_chunks", () => {
  const split = splitLines();
  expect(split("one\r")).toEqual([]);
  expect(split("\ntwo\n")).toEqual(["one", "two"]);
});
test("empty_lines_are_kept", () => {
  expect(splitLines()("\n\na\n")).toEqual(["", "", "a"]);
});
test("plain_strips_the_colour_codes_of_a_terminal_line", () => {
  const recorded =
    "\u001b[1m\u001b[38;5;246mView:\u001b[39m\u001b[22m \u001b[4mhttps://claude.ai/code/session_01Abc?x=1\u001b[24m";
  expect(plain(recorded)).toBe("View: https://claude.ai/code/session_01Abc?x=1");
});
test("plain_strips_osc_sequences", () => {
  const link =
    "\u001b]8;;https://example.test/a\u0007link\u001b]8;;\u0007 and \u001b]0;title\u001b\\done";
  expect(plain(link)).toBe("link and done");
});
test("plain_leaves_ordinary_text", () => {
  expect(plain("Created cloud session: a [b] (c)")).toBe("Created cloud session: a [b] (c)");
});
test("a_terminal_line_ending_with_two_returns_loses_both", () => {
  expect(splitLines()("one\r\r\ntwo\r\n")).toEqual(["one", "two"]);
});
test("a_return_inside_a_line_stays", () => {
  expect(splitLines()("50%\r100%\n")).toEqual(["50%\r100%"]);
});
