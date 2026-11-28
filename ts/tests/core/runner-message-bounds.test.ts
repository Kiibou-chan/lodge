import { expect, spyOn, test } from "bun:test";
import { frame, parseFromRunner, parseToRunner, type Start } from "#core";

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
const HELLO = {
  type: "hello",
  version: "0.3.0",
  live: [],
  agents: { "claude-code": "default" },
  key: "a".repeat(64),
};
const STARTED = { type: "started", session: "r-3m8qk2", mode: "default", cloud: "session_Ab9" };
const SAY = { type: "say", session: "r-3m8qk2", upTo: 0, text: "x", cloud: "session_Ab9" };
const DIGITS = "0123456789abcdefghjkmnpqrstvwxyz";
const IDS = Array.from({ length: 257 }, (_, i) => `r-0000${DIGITS[i >> 5]}${DIGITS[i & 31]}`);
const text = (value: unknown) => JSON.stringify(value);

// Every text field a runner may pass on as an argument, an environment value, or a path.
test.each([
  ["start", START, ["session", "project", "task", "agent", "token", "mode", "starter", "root"]],
  ["started", STARTED, ["session", "mode", "cloud"]],
  ["say", SAY, ["session", "cloud"]],
  ["hello", HELLO, ["version", "key"]],
] as const)("no_%s_field_accepts_a_leading_dash", (type, message, fields) => {
  const parse = type === "start" || type === "say" ? parseToRunner : parseFromRunner;
  expect(parse(text(message)).kind).toBe("parsed");
  for (const field of fields) {
    const value = (message as Record<string, unknown>)[field];
    for (const dashed of [`-${value}`, `--${value}`, `-${String(value).slice(1)}`])
      expect([field, parse(text({ ...message, [field]: dashed })).kind]).toEqual([
        field,
        "refused",
      ]);
  }
});
test("session_token_refuses_a_flag", () => {
  const parsed = parseToRunner(text({ ...START, token: "--dangerously-skip-permissions" }));
  expect(parsed).toMatchObject({
    kind: "refused",
    why: "token: must be a session token for a local agent",
  });
});
test("live_is_bounded_and_distinct", () => {
  const welcome = { type: "welcome", machine: "m-3m8qk2" };
  expect(parseToRunner(text({ ...welcome, live: IDS.slice(0, 256) })).kind).toBe("parsed");
  for (const live of [IDS, ["r-3m8qk2", "r-3m8qk2"]]) {
    const why = "live: must be a list of at most 256 distinct r- IDs";
    expect(parseToRunner(text({ ...welcome, live }))).toMatchObject({ kind: "refused", why });
    expect(parseFromRunner(text({ ...HELLO, live }))).toMatchObject({ kind: "refused", why });
  }
});
test.each([
  ["frame", (deep: string) => deep],
  ["field", (deep: string) => `{"type":"ping","x":${deep}}`],
  ["known field", (deep: string) => frame({ ...START, brief: "x" }).replace('"x"', deep)],
])("deep_nesting_in_a_%s_is_refused", (_where, wrap) => {
  const deep = `${"[".repeat(1_000_000)}${"]".repeat(1_000_000)}`;
  expect(parseToRunner(wrap(deep)).kind).toBe("refused");
  expect(parseFromRunner(wrap(deep)).kind).toBe("refused");
});
test("an_engine_error_from_json_parse_is_a_refusal", () => {
  const spy = spyOn(JSON, "parse").mockImplementation(() => {
    throw new RangeError("Maximum call stack size exceeded");
  });
  try {
    expect(parseToRunner("{}")).toMatchObject({ kind: "refused", why: "frame: not JSON" });
    expect(parseFromRunner("{}")).toMatchObject({ kind: "refused", why: "frame: not JSON" });
  } finally {
    spy.mockRestore();
  }
});
