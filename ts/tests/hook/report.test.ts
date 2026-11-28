import { expect, test } from "bun:test";
import { type Report, type Reporting, report, run, type Send } from "#hook";
import { context, payload, resolve } from "./support.ts";

const TOKEN = "made-up-session-token";
const TRANSCRIPT = [
  JSON.stringify({ type: "user", message: { role: "user", content: "made-up request" } }),
  JSON.stringify({
    type: "assistant",
    message: {
      id: "msg_1",
      model: "model-large",
      usage: {
        input_tokens: 3,
        output_tokens: 4,
        cache_read_input_tokens: 5,
        cache_creation_input_tokens: 6,
      },
    },
  }),
].join("\n");

function reporting(
  env: Record<string, string | undefined> = { LODGE_SESSION: "r-abc123", LODGE_TOKEN: TOKEN },
  transcript: (path: string) => Promise<string | null> = async () => TRANSCRIPT,
  fail: (sent: Report) => boolean = () => false,
) {
  const sent: [Report, string][] = [];
  const read: string[] = [];
  const send: Send = async (value, token) => {
    sent.push([value, token]);
    if (fail(value)) throw new Error("unreachable server");
  };
  const reports: Reporting = {
    env,
    transcript: async (path) => {
      read.push(path);
      return await transcript(path);
    },
    send,
  };
  return { reports, sent, read };
}
const toolEvent = {
  session_id: "claude-session-1",
  transcript_path: "/synthetic/transcripts/one.jsonl",
  cwd: "/synthetic/project",
  hook_event_name: "PostToolUse",
  tool_name: "Bash",
  tool_input: { command: "ls" },
};
const stopEvent = {
  session_id: "claude-session-1",
  transcript_path: "/synthetic/transcripts/one.jsonl",
  cwd: "/synthetic/project",
  hook_event_name: "Stop",
  stop_hook_active: false,
  last_assistant_message: "made-up answer",
};

test("report_sends_a_heartbeat_after_a_tool_call", async () => {
  const r = reporting();
  await report(toolEvent, r.reports);
  expect(r.sent).toEqual([[{ kind: "heartbeat", session: "r-abc123" }, TOKEN]]);
  expect(r.read).toEqual([]);
});

test("report_sends_status_then_usage_at_a_stop", async () => {
  const r = reporting();
  await report(stopEvent, r.reports);
  expect(r.read).toEqual(["/synthetic/transcripts/one.jsonl"]);
  expect(r.sent).toEqual([
    [{ kind: "status", session: "r-abc123", status: "stopped" }, TOKEN],
    [
      {
        kind: "usage",
        session: "r-abc123",
        claudeSession: "claude-session-1",
        usage: { "model-large": { input: 3, output: 4, cacheRead: 5, cacheWrite: 6 } },
      },
      TOKEN,
    ],
  ]);
});

const readers: readonly [string, unknown, (path: string) => Promise<string | null>][] = [
  ["an unreadable transcript", { ...stopEvent }, async () => null],
  [
    "a reader that fails",
    { ...stopEvent },
    async () => {
      throw new Error("permission denied");
    },
  ],
  ["no transcript path", { ...stopEvent, transcript_path: 7 }, async () => TRANSCRIPT],
];
test.each(readers)("report_answers_unknown_usage_for_%s", async (_name, event, transcript) => {
  const r = reporting(undefined, transcript);
  await report(event, r.reports);
  expect(r.sent.map(([value]) => value)).toEqual([
    { kind: "status", session: "r-abc123", status: "stopped" },
    { kind: "usage", session: "r-abc123", claudeSession: "claude-session-1", usage: "unknown" },
  ]);
});

test.each([
  ["no session", { LODGE_TOKEN: TOKEN }],
  ["an empty session", { LODGE_SESSION: "", LODGE_TOKEN: TOKEN }],
  ["no token", { LODGE_SESSION: "r-abc123" }],
  ["an empty token", { LODGE_SESSION: "r-abc123", LODGE_TOKEN: "" }],
] as const)("report_sends_nothing_with_%s", async (_name, env) => {
  for (const event of [toolEvent, stopEvent]) {
    const r = reporting(env);
    await report(event, r.reports);
    expect([r.sent, r.read]).toEqual([[], []]);
  }
});

test.each([
  [null],
  ["Stop"],
  [[stopEvent]],
  [{ ...stopEvent, hook_event_name: "SessionStart" }],
  [{ ...stopEvent, hook_event_name: "SubagentStop" }],
  [{ ...toolEvent, hook_event_name: undefined }],
] as const)("report_ignores_other_events %#", async (event: unknown) => {
  const r = reporting();
  await report(event, r.reports);
  expect(r.sent).toEqual([]);
});

test("report_keeps_a_missing_claude_session_as_null", async () => {
  const r = reporting();
  await report({ hook_event_name: "Stop" }, r.reports);
  expect(r.sent.map(([value]) => value)).toEqual([
    { kind: "status", session: "r-abc123", status: "stopped" },
    { kind: "usage", session: "r-abc123", claudeSession: null, usage: "unknown" },
  ]);
});

test("report_sends_usage_when_sending_the_status_fails", async () => {
  const r = reporting(undefined, undefined, (value) => value.kind === "status");
  await report(stopEvent, r.reports);
  expect(r.sent.map(([value]) => value.kind)).toEqual(["status", "usage"]);
});

test("report_survives_a_send_that_throws_before_its_promise", async () => {
  const reports: Reporting = {
    env: { LODGE_SESSION: "r-abc123", LODGE_TOKEN: TOKEN },
    transcript: async () => TRANSCRIPT,
    send: () => {
      throw new Error("not bound");
    },
  };
  await report(stopEvent, reports);
  await report(toolEvent, reports);
});

test("report_payloads_never_carry_the_token", async () => {
  const r = reporting();
  await report(toolEvent, r.reports);
  await report(stopEvent, r.reports);
  for (const [value] of r.sent) expect(JSON.stringify(value)).not.toContain(TOKEN);
});

async function hook(raw: string, reports: Reporting | null) {
  let output = "";
  const code = await run(
    async () => raw,
    (value) => {
      output += value;
    },
    async () => context("/synthetic/project"),
    resolve,
    null,
    reports,
  );
  return [code, output] as const;
}

test("run_keeps_the_advice_unchanged_and_sends_a_heartbeat_too", async () => {
  const edit = JSON.stringify({
    ...payload("/synthetic/project/lodge/decisions/d-abc123-slug.md"),
    hook_event_name: "PostToolUse",
  });
  const before = await hook(edit, null);
  expect(before[1]).toContain("lodge draft");
  const r = reporting();
  expect(await hook(edit, r.reports)).toEqual(before);
  expect(r.sent).toEqual([[{ kind: "heartbeat", session: "r-abc123" }, TOKEN]]);
});

test("run_without_a_session_behaves_as_before", async () => {
  const edit = JSON.stringify(payload("/synthetic/project/lodge/decisions/d-abc123-slug.md"));
  const r = reporting({});
  expect(await hook(edit, r.reports)).toEqual(await hook(edit, null));
  expect(r.sent).toEqual([]);
});

test("run_at_a_stop_exits_0_and_prints_nothing_even_when_sending_fails", async () => {
  const r = reporting(undefined, undefined, () => true);
  expect(await hook(JSON.stringify(stopEvent), r.reports)).toEqual([0, ""]);
  expect(r.sent.map(([value]) => value.kind)).toEqual(["status", "usage"]);
});

test("run_reports_after_a_tool_call_whose_advice_lookup_fails", async () => {
  const r = reporting();
  const code = await run(
    async () => JSON.stringify({ ...payload("/synthetic/elsewhere/a.md"), ...toolEvent }),
    () => {
      throw new Error("stdout closed");
    },
    async () => {
      throw new Error("no repository");
    },
    resolve,
    null,
    r.reports,
  );
  expect(code).toBe(0);
  expect(r.sent.map(([value]) => value.kind)).toEqual(["heartbeat"]);
});

test("run_sends_nothing_for_unparsable_input", async () => {
  const r = reporting();
  expect(await hook("{not json", r.reports)).toEqual([0, ""]);
  expect(r.sent).toEqual([]);
});
