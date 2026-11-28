import { expect, test } from "bun:test";
import { CLOUD_MARKER, isCloudSession, report } from "#hook";
import { reporting, TOKEN } from "./report-fakes.ts";

const CLOUD = "session_01abc";
const cloudStop = {
  session_id: CLOUD,
  transcript_path: "/synthetic/transcripts/cloud.jsonl",
  cwd: "/synthetic/project",
  hook_event_name: "Stop",
  stop_hook_active: false,
  last_assistant_message: "made-up cloud answer",
};
const MARKED = { [CLOUD_MARKER]: "true" };
const usage = {
  kind: "usage" as const,
  session: null,
  claudeSession: CLOUD,
  usage: { "model-large": { input: 3, output: 4, cacheRead: 5, cacheWrite: 6 } },
};

test("is_cloud_session_reads_the_marker_and_fails_closed", () => {
  expect(isCloudSession(MARKED)).toBe(true);
  for (const value of [undefined, "", "false", "0", "yes", "TRUE"])
    expect(isCloudSession({ [CLOUD_MARKER]: value })).toBe(false);
  expect(isCloudSession({})).toBe(false);
});

test("a_cloud_stop_sends_the_reply_then_usage_by_its_claude_session", async () => {
  const r = reporting(MARKED);
  await report(cloudStop, r.reports);
  expect(r.sent).toEqual([
    [{ kind: "reply", claudeSession: CLOUD, text: "made-up cloud answer" }, null],
    [usage, null],
  ]);
});

test("a_stop_without_the_marker_sends_usage_only_and_never_the_message", async () => {
  const r = reporting({ LODGE_TOKEN: TOKEN });
  await report(cloudStop, r.reports);
  expect(r.sent).toEqual([[usage, TOKEN]]);
  expect(JSON.stringify(r.sent)).not.toContain("made-up cloud answer");
});

test("a_local_session_never_sends_its_last_message_even_with_the_marker", async () => {
  const r = reporting({ ...MARKED, LODGE_SESSION: "r-abc123", LODGE_TOKEN: TOKEN });
  await report(cloudStop, r.reports);
  expect(r.sent.map(([value]) => value.kind)).toEqual(["status", "usage"]);
  expect(JSON.stringify(r.sent)).not.toContain("made-up cloud answer");
});

test("a_stop_without_a_session_whose_id_is_no_cloud_id_sends_nothing", async () => {
  for (const id of ["claude-session-1", "session_", `session_${"a".repeat(65)}`, 7]) {
    const r = reporting(MARKED);
    await report({ ...cloudStop, session_id: id }, r.reports);
    expect([r.sent, r.read]).toEqual([[], []]);
  }
});

test("a_cloud_stop_with_no_last_message_sends_usage_only", async () => {
  for (const last of [undefined, "", 7]) {
    const r = reporting(MARKED);
    await report({ ...cloudStop, last_assistant_message: last }, r.reports);
    expect(r.sent).toEqual([[usage, null]]);
  }
});

test("a_cloud_session_reports_nothing_on_other_events", async () => {
  for (const event of ["PostToolUse", "SessionEnd", "SubagentStop"]) {
    const r = reporting(MARKED);
    await report({ ...cloudStop, hook_event_name: event }, r.reports);
    expect(r.sent).toEqual([]);
  }
});

test("a_cloud_stop_sends_usage_when_sending_the_reply_fails", async () => {
  const r = reporting(MARKED, undefined, (value) => value.kind === "reply");
  await report(cloudStop, r.reports);
  expect(r.sent.map(([value]) => value.kind)).toEqual(["reply", "usage"]);
});
test("a_cloud_stop_sends_lodges_sentence_in_place_of_a_last_message_over_256_kib", async () => {
  const r = reporting(MARKED);
  const big = `${"é".repeat(128 * 1024)}x`;
  await report({ ...cloudStop, last_assistant_message: big }, r.reports);
  expect(r.sent[0]?.[0]).toEqual({
    kind: "reply",
    claudeSession: CLOUD,
    text: "lodge left out a reply of 262145 bytes, since a reply holds at most 256 KiB.",
  });
  const exact = "x".repeat(256 * 1024);
  const at = reporting(MARKED);
  await report({ ...cloudStop, last_assistant_message: exact }, at.reports);
  expect(at.sent[0]?.[0]).toMatchObject({ kind: "reply", text: exact });
});
