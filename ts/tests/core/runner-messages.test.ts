import { expect, test } from "bun:test";
import {
  BRIEF_LIMIT,
  CLOUD_ARGUMENT_LIMIT,
  CLOUD_ID,
  FRAME_LIMIT,
  type FromRunner,
  frame,
  parseFromRunner,
  parseToRunner,
  REASON_LIMIT,
  RUNNER_ENDS,
  type RunnerEnd,
  type Start,
  type ToRunner,
} from "#core";

const KEY = "a".repeat(64);
const START: Start = {
  type: "start",
  session: "r-3m8qk2",
  project: "demo",
  task: "k-3m8qk2",
  agent: "claude-code",
  brief: "lodge: do the task",
  token: "lodge_abcDEF123-_",
  mode: "default",
  starter: "person",
  root: "k-3m8qk2",
  depth: 0,
};
const TO_RUNNER: readonly ToRunner[] = [
  { type: "challenge", proof: KEY },
  { type: "welcome", machine: "m-3m8qk2", live: ["r-3m8qk2", "r-000000"] },
  { type: "welcome", machine: "m-3m8qk2", live: [] },
  START,
  { ...START, agent: "cloud", token: null, mode: "", starter: "r-000000", depth: 2 },
  { ...START, agent: "codex", token: null, mode: "read-only", depth: 1 },
  { type: "say", session: "r-3m8qk2", upTo: 17, text: "hello", cloud: null },
  { type: "say", session: "r-3m8qk2", upTo: 0, text: "-x", cloud: "session_Ab9" },
  { type: "stop", session: "r-3m8qk2" },
  { type: "ping" },
];
const FROM_RUNNER: readonly FromRunner[] = [
  {
    type: "hello",
    version: "0.3.0",
    live: ["r-3m8qk2"],
    agents: { "claude-code": "acceptEdits", codex: "read-only", cloud: "" },
    key: KEY,
  },
  { type: "hello", version: "0.3.0", live: [], agents: {}, key: KEY },
  { type: "started", session: "r-3m8qk2", mode: "default", cloud: null },
  { type: "started", session: "r-3m8qk2", mode: "", cloud: "session_01HZ" },
  { type: "refused", session: "r-3m8qk2", reason: "busy" },
  { type: "reply", session: "r-3m8qk2", text: "done" },
  { type: "relayed", session: "r-3m8qk2", upTo: 4 },
  { type: "declined", session: "r-3m8qk2", upTo: 5 },
  { type: "exited", session: "r-3m8qk2", code: 0, reason: null },
  { type: "exited", session: "r-3m8qk2", code: null, reason: null },
  {
    type: "exited",
    session: "r-3m8qk2",
    code: 1,
    reason: { by: "agent", text: "the agent's own words" },
  },
  {
    type: "exited",
    session: "r-3m8qk2",
    code: 1,
    reason: { by: "agent", text: "é".repeat(REASON_LIMIT) },
  },
  ...Object.keys(RUNNER_ENDS).map(
    (code): FromRunner => ({
      type: "exited",
      session: "r-3m8qk2",
      code: 0,
      reason: { by: "runner", code: code as RunnerEnd },
    }),
  ),
  { type: "pong" },
];

test.each(TO_RUNNER.map((m) => [m.type, m]))("to_runner_round_trips %p", (_, message) => {
  expect(parseToRunner(frame(message))).toEqual({ kind: "parsed", message });
});
test.each(FROM_RUNNER.map((m) => [m.type, m]))("from_runner_round_trips %p", (_, message) => {
  expect(parseFromRunner(frame(message))).toEqual({ kind: "parsed", message });
});
test("each_side_refuses_the_other_sides_frames", () => {
  expect(parseToRunner(frame({ type: "pong" })).kind).toBe("refused");
  expect(parseFromRunner(frame({ type: "ping" })).kind).toBe("refused");
});
function toRunner(value: unknown): string {
  const parsed = parseToRunner(JSON.stringify(value));
  return parsed.kind === "refused" ? parsed.why : "parsed";
}
function fromRunner(value: unknown): string {
  const parsed = parseFromRunner(JSON.stringify(value));
  return parsed.kind === "refused" ? parsed.why : "parsed";
}
const big = (bytes: number): string => "x".repeat(bytes);
test.each([
  ["unknown type", { type: "launch" }, "type"],
  ["no type", { session: "r-3m8qk2" }, "type"],
  ["unknown field", { ...START, folder: "/tmp" }, "unknown field"],
  ["missing field", { ...START, brief: undefined }, "brief"],
  ["wrong type", { ...START, depth: "0" }, "depth"],
  ["malformed session", { ...START, session: "r-3M8QK2" }, "session"],
  ["malformed task", { ...START, task: "r-3m8qk2" }, "task"],
  ["malformed root", { ...START, root: "k-3m8qk" }, "root"],
  ["malformed starter", { ...START, starter: "agent" }, "starter"],
  ["malformed project", { ...START, project: "Demo" }, "project"],
  ["unknown agent", { ...START, agent: "gemini" }, "agent"],
  ["brief over its limit", { ...START, brief: big(BRIEF_LIMIT + 1) }, "brief"],
  ["brief over its limit in bytes", { ...START, brief: "é".repeat(BRIEF_LIMIT / 2 + 1) }, "brief"],
  ["empty brief", { ...START, brief: "" }, "brief"],
  ["cloud start with a token", { ...START, agent: "cloud", mode: "" }, "token"],
  ["Claude Code start without a token", { ...START, token: null }, "token"],
  ["Codex start with a token", { ...START, agent: "codex", mode: "read-only" }, "token"],
  ["empty token", { ...START, token: "" }, "token"],
  ["token with a newline", { ...START, token: "lodge_a\nb" }, "token"],
  ["depth above", { ...START, depth: 3 }, "depth"],
  ["depth below", { ...START, depth: -1 }, "depth"],
  ["depth fraction", { ...START, depth: 0.5 }, "depth"],
  ["mode outside modes", { ...START, mode: "bypassPermissions" }, "mode"],
  ["mode of another kind", { ...START, mode: "read-only" }, "mode"],
  ["cloud with a mode", { ...START, agent: "cloud", token: null, mode: "default" }, "mode"],
  ["empty say", { type: "say", session: "r-3m8qk2", upTo: 1, text: "", cloud: null }, "text"],
  [
    "say cloud newline",
    { type: "say", session: "r-3m8qk2", upTo: 1, text: "a", cloud: "session_a\n" },
    "cloud",
  ],
  [
    "say cloud dash",
    { type: "say", session: "r-3m8qk2", upTo: 1, text: "a", cloud: "-session_a" },
    "cloud",
  ],
  ["say negative", { type: "say", session: "r-3m8qk2", upTo: -1, text: "a", cloud: null }, "upTo"],
  ["challenge proof", { type: "challenge", proof: "A".repeat(64) }, "proof"],
  ["welcome machine", { type: "welcome", machine: "d-3m8qk2", live: [] }, "machine"],
  ["welcome live", { type: "welcome", machine: "m-3m8qk2", live: ["k-3m8qk2"] }, "live"],
  ["welcome live not a list", { type: "welcome", machine: "m-3m8qk2", live: "r-3m8qk2" }, "live"],
  ["ping with a field", { type: "ping", at: 1 }, "unknown field"],
  ["prototype type", { type: "toString" }, "type"],
])("to_runner_refuses %p", (_, value, field) => {
  expect(toRunner(value)).toStartWith(field);
});
const HELLO = { type: "hello", version: "0.3.0", live: [], agents: {}, key: KEY };
test.each([
  ["key too short", { ...HELLO, key: "a".repeat(63) }, "key"],
  ["key not hex", { ...HELLO, key: "g".repeat(64) }, "key"],
  ["key upper case", { ...HELLO, key: "A".repeat(64) }, "key"],
  [
    "local mode outside modes",
    { ...HELLO, agents: { "claude-code": "bypassPermissions" } },
    "agents",
  ],
  ["local mode of another kind", { ...HELLO, agents: { codex: "default" } }, "agents"],
  ["cloud with a mode", { ...HELLO, agents: { cloud: "default" } }, "agents"],
  ["unknown agent", { ...HELLO, agents: { gemini: "default" } }, "agents"],
  ["agents a list", { ...HELLO, agents: [] }, "agents"],
  ["empty version", { ...HELLO, version: "" }, "version"],
  ["version with a space", { ...HELLO, version: "0.3 .0" }, "version"],
  ["live entry", { ...HELLO, live: ["r-3m8qk2", 3] }, "live"],
  [
    "started cloud newline",
    { type: "started", session: "r-3m8qk2", mode: "", cloud: "session_x\n" },
    "cloud",
  ],
  [
    "started cloud dash",
    { type: "started", session: "r-3m8qk2", mode: "", cloud: "-session_x" },
    "cloud",
  ],
  ["started mode", { type: "started", session: "r-3m8qk2", mode: "yolo", cloud: null }, "mode"],
  ["refused reason", { type: "refused", session: "r-3m8qk2", reason: "nope" }, "reason"],
  ["reply text", { type: "reply", session: "r-3m8qk2", text: 3 }, "text"],
  ["relayed upTo", { type: "relayed", session: "r-3m8qk2", upTo: 1.5 }, "upTo"],
  ["exited code", { type: "exited", session: "r-3m8qk2", code: "0", reason: null }, "code"],
  ["exited session", { type: "exited", session: "x", code: 0, reason: null }, "session"],
  ["exited reason", { type: "exited", session: "r-3m8qk2", code: 1, reason: 3 }, "reason"],
  ["exited free text", { type: "exited", session: "r-3m8qk2", code: 1, reason: "x" }, "reason"],
  [
    "exited reason over its limit",
    {
      type: "exited",
      session: "r-3m8qk2",
      code: 1,
      reason: { by: "agent", text: big(REASON_LIMIT + 1) },
    },
    "reason",
  ],
  [
    "exited runner text",
    { type: "exited", session: "r-3m8qk2", code: 1, reason: { by: "runner", text: "x" } },
    "reason",
  ],
  [
    "exited unknown code",
    { type: "exited", session: "r-3m8qk2", code: 1, reason: { by: "runner", code: "toString" } },
    "reason",
  ],
  [
    "exited lodge label",
    { type: "exited", session: "r-3m8qk2", code: 1, reason: { by: "lodge", code: "silent" } },
    "reason",
  ],
  [
    "exited reason extra key",
    {
      type: "exited",
      session: "r-3m8qk2",
      code: 1,
      reason: { by: "agent", text: "x", code: "silent" },
    },
    "reason",
  ],
  ["exited without a reason", { type: "exited", session: "r-3m8qk2", code: 1 }, "reason"],
  ["unknown field", { ...HELLO, token: "lodgem_x" }, "unknown field"],
  ["missing field", { type: "relayed", session: "r-3m8qk2" }, "upTo"],
])("from_runner_refuses %p", (_, value, field) => {
  expect(fromRunner(value)).toStartWith(field);
});
test.each([
  ["not JSON", "{"],
  ["a list", "[]"],
  ["a string", '"ping"'],
  ["null", "null"],
])("non_objects_are_refused %p", (_, text) => {
  expect(parseToRunner(text).kind).toBe("refused");
  expect(parseFromRunner(text).kind).toBe("refused");
});
test("text_over_the_frame_limit_is_refused", () => {
  const text = JSON.stringify({ type: "reply", session: "r-3m8qk2", text: big(FRAME_LIMIT) });
  expect(parseFromRunner(text)).toMatchObject({ kind: "refused", why: "frame: over 2 MiB" });
  const wide = JSON.stringify({
    type: "reply",
    session: "r-3m8qk2",
    text: "é".repeat(FRAME_LIMIT / 2),
  });
  expect(parseFromRunner(wide).kind).toBe("refused");
  expect(parseToRunner(`${big(FRAME_LIMIT + 1)}`).kind).toBe("refused");
});
test("limits_and_cloud_id", () => {
  expect([FRAME_LIMIT, BRIEF_LIMIT, CLOUD_ARGUMENT_LIMIT]).toEqual([2097152, 1048576, 122880]);
  expect(CLOUD_ID.test("session_01HZabc")).toBe(true);
  for (const bad of [
    "session_",
    "session_a\n",
    "-session_a",
    "session_a-b",
    `session_${"a".repeat(65)}`,
  ])
    expect(CLOUD_ID.test(bad)).toBe(false);
});
