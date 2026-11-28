import { expect, test } from "bun:test";
import type { Start } from "#core";
import { endLine, refusalLine, startLine } from "#runner";

const TOKEN = "lodge_k7q2v9x4m3n8p5r6t1w0y2z4a6b8c0";
const BRIEF = "A synthetic brief about the widget catalogue.";
const START: Start = {
  type: "start",
  session: "r-aaaaaa",
  project: "work",
  task: "k-bbbbbb",
  agent: "claude-code",
  brief: BRIEF,
  token: TOKEN,
  mode: "default",
  starter: "r-cccccc",
  root: "k-dddddd",
  depth: 1,
};

test("a_start_line_names_session_task_agent_folder_starter_root_and_depth", () => {
  expect(startLine(START, "/srv/one")).toBe(
    "start r-aaaaaa task k-bbbbbb project work agent claude-code mode default folder /srv/one starter r-cccccc root k-dddddd depth 1",
  );
});
test("a_refusal_line_names_the_start_and_the_reason", () => {
  expect(refusalLine(START.session, "busy", START)).toBe(
    "refused r-aaaaaa reason busy task k-bbbbbb project work agent claude-code mode default starter r-cccccc root k-dddddd depth 1",
  );
});
test("a_refusal_line_of_a_malformed_start_names_only_the_session", () => {
  expect(refusalLine("r-aaaaaa", "malformed", null)).toBe("refused r-aaaaaa reason malformed");
});
test("an_end_line_names_the_session_task_and_exit", () => {
  expect(endLine("r-aaaaaa", "k-bbbbbb", 0)).toBe("end r-aaaaaa task k-bbbbbb exit 0");
  expect(endLine("r-aaaaaa", "k-bbbbbb", null)).toBe("end r-aaaaaa task k-bbbbbb exit signal");
});
test("an_end_line_quotes_the_agents_reason_as_the_agents", () => {
  expect(endLine("r-aaaaaa", "k-bbbbbb", 1, { by: "agent", text: 'fatal: "x" [token]' })).toBe(
    'end r-aaaaaa task k-bbbbbb exit 1; why it ended, in the agent\'s own words: "fatal: \\"x\\" [token]"',
  );
});
test("an_end_line_gives_the_runners_reason_in_its_own_words_from_the_table", () => {
  expect(endLine("r-aaaaaa", "k-bbbbbb", 0, { by: "runner", code: "no-thread" })).toBe(
    "end r-aaaaaa task k-bbbbbb exit 0; why it ended, in lodge's words: Codex printed no thread ID",
  );
});
test("log_lines_never_hold_the_token_or_the_brief", () => {
  const lines = [
    startLine(START, "/srv/one"),
    refusalLine(START.session, "limit", START),
    endLine(START.session, START.task, 1),
  ];
  for (const line of lines) {
    expect(line.includes(TOKEN)).toBe(false);
    expect(line.includes(BRIEF)).toBe(false);
  }
});
test("a_folder_with_a_line_break_is_one_line", () => {
  const line = startLine(START, "/srv/one\nstart r-ffffff");
  expect(line.split("\n")).toHaveLength(1);
});
