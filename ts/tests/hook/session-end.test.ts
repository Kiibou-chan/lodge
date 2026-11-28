import { expect, test } from "bun:test";
import { report } from "#hook";
import { reporting, TOKEN } from "./report-fakes.ts";

const endEvent = {
  session_id: "claude-session-1",
  transcript_path: "/synthetic/transcripts/one.jsonl",
  cwd: "/synthetic/project",
  hook_event_name: "SessionEnd",
  reason: "prompt_input_exit",
};
test.each(["prompt_input_exit", "logout", "other", undefined])(
  "report_sends_usage_then_end_when_the_session_ends %s",
  async (reason) => {
    const r = reporting();
    await report({ ...endEvent, reason }, r.reports);
    expect(r.read).toEqual(["/synthetic/transcripts/one.jsonl"]);
    expect(r.sent).toEqual([
      [
        {
          kind: "usage",
          session: "r-abc123",
          claudeSession: "claude-session-1",
          usage: { "model-large": { input: 3, output: 4, cacheRead: 5, cacheWrite: 6 } },
        },
        TOKEN,
      ],
      [{ kind: "end", session: "r-abc123", claudeSession: "claude-session-1" }, TOKEN],
    ]);
  },
);

test.each(["clear", "resume"])(
  "report_sends_only_usage_when_claude_code_goes_on_after_%s",
  async (reason) => {
    const r = reporting();
    await report({ ...endEvent, reason }, r.reports);
    expect(r.sent.map(([value]) => value.kind)).toEqual(["usage"]);
  },
);

test("report_ends_the_session_when_sending_its_usage_fails", async () => {
  const r = reporting(undefined, undefined, (value) => value.kind === "usage");
  await report(endEvent, r.reports);
  expect(r.sent.map(([value]) => value.kind)).toEqual(["usage", "end"]);
});

test("report_ends_without_a_claude_session_when_the_event_names_none", async () => {
  const r = reporting();
  await report({ ...endEvent, session_id: 7 }, r.reports);
  expect(r.sent.at(-1)?.[0]).toEqual({ kind: "end", session: "r-abc123", claudeSession: null });
});
