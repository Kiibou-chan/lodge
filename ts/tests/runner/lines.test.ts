import { expect, test } from "bun:test";
import { LINE_LIMIT, LineTooLong, plain, splitLines } from "#runner";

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
// Claude Code 2.1.332 lays out its words with cursor moves, not spaces.
test("plain_turns_a_column_move_or_a_cursor_forward_into_one_space", () => {
  expect(plain("\u001b[3GOn\u001b[6Gthe\u001b[2Cmove\u001b[1m!\u001b[22m")).toBe(" On the move!");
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
test("a_long_line_in_many_chunks_arrives_whole", () => {
  const split = splitLines();
  const chunk = "x".repeat(64 * 1024);
  for (let i = 0; i < 64; i += 1) expect(split(chunk)).toEqual([]);
  expect(split("\n")).toEqual([chunk.repeat(64)]);
});
test("a_line_over_the_limit_is_refused_by_name", () => {
  const split = splitLines(16);
  expect(split("0123456789")).toEqual([]);
  expect(() => split("0123456789")).toThrow(new LineTooLong(16));
});
test("a_line_at_the_limit_passes", () => {
  const split = splitLines(16);
  expect(split("0123456789")).toEqual([]);
  expect(split("012345\nab")).toEqual(["0123456789012345"]);
  expect(split("c\n")).toEqual(["abc"]);
});
test("the_default_limit_is_8_mib", () => {
  expect(LINE_LIMIT).toBe(8 * 1024 * 1024);
});
