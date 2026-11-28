import { afterAll, expect, test } from "bun:test";
import { run } from "#cli";
import { cleanupProjects } from "../e2e/project.ts";
import { answer, clientHarness, failure } from "./client-support.ts";

afterAll(cleanupProjects);

const { cli } = await clientHarness();
const RUN = {
  id: "r-000001",
  task: "k-000001",
  agent: "claude-code",
  token: "t-000001",
  started: "T1",
  by: "ada",
  status: "stopped",
  steps: [
    { text: "Draw the form", state: "done" },
    { text: "Wire the button", state: "open" },
  ],
  heartbeat: "T2",
  heartbeatMs: 2,
  usage: [
    {
      claudeSession: "c-1",
      usage: { "claude-x": { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } },
      at: "T3",
    },
    { claudeSession: null, usage: "unknown", at: "T4" },
  ],
  ended: { by: "ada", at: "T5" },
};
async function invoke(
  argv: string[],
  respond: (body: Record<string, unknown>, operation: string) => unknown,
  env: Record<string, string> = {},
) {
  let out = "",
    err = "";
  const code = await run(argv, {
    cwd: cli.root,
    env: { LODGE_TOKEN: "t", ...env },
    version: "0.3.0",
    fetch: async (request) =>
      answer({
        result: respond(
          (await request.json()) as Record<string, unknown>,
          new URL(request.url).pathname.split("/").at(-1) ?? "",
        ),
      }),
    out: (t) => {
      out += t;
    },
    err: (t) => {
      err += t;
    },
  });
  return { code, out, err };
}

test("start_prints_the_token_once_with_what_to_set", async () => {
  const r = await invoke(["session", "start", "k-000001", "claude-code"], (body, operation) => {
    expect([operation, body]).toEqual([
      "session-start",
      { project: "work", task: "k-000001", agent: "claude-code" },
    ]);
    return { session: { ...RUN, status: null, ended: null }, token: "lodge_secret" };
  });
  expect(r).toEqual({
    code: 0,
    err: "",
    out: [
      "started r-000001 · live · claude-code on k-000001",
      "lodge_secret",
      "the token is shown once: set LODGE_TOKEN to it, LODGE_SESSION to r-000001, and LODGE_SERVER to https://lodge.test/work in the session's environment",
      "",
    ].join("\n"),
  });
});
test("show_labels_what_the_session_reported", async () => {
  const r = await invoke(["session", "show", "r-000001"], () => RUN);
  expect(r.out).toBe(
    [
      "r-000001 · ended · claude-code on k-000001 · reported status: stopped",
      "started by ada at T1",
      "reported heartbeat at T2",
      "reported steps:",
      "  done · Draw the form",
      "  open · Wire the button",
      "reported usage:",
      "  c-1 at T3: claude-x 1 in, 2 out, 3 cache read, 4 cache write",
      "  no Claude Code session at T4: unknown",
      "ended by ada at T5",
      "",
    ].join("\n"),
  );
});
test.each([
  [
    { by: "agent", text: "Out of\u0007 credit\nretry" },
    'why it ended, in the agent\'s own words: "Out of credit retry"',
  ],
  [
    { by: "runner", code: "no-thread" },
    "why it ended, in lodge's words: Codex printed no thread ID",
  ],
  [{ by: "runner", code: "spawn-failed" }, undefined],
  [null, undefined],
])("show_prints_why_the_session_ended %#", async (endReason, line) => {
  const r = await invoke(["session", "show", "r-000001"], () => ({ ...RUN, endReason }));
  const last = r.out.trimEnd().split("\n").at(-1);
  expect(last).toBe(line ?? "ended by ada at T5");
});
test("the_session_comes_from_the_option_or_lodge_session", async () => {
  const sent: unknown[] = [];
  const respond = (body: Record<string, unknown>) => {
    sent.push(body["session"]);
    return { ...RUN, ended: null, status: null, steps: [], usage: [], heartbeat: null };
  };
  expect((await invoke(["session", "heartbeat"], respond, { LODGE_SESSION: "r-env000" })).out).toBe(
    "r-000001 · live · claude-code on k-000001 · reported status: none\n",
  );
  await invoke(["session", "end", "--session", "r-opt000"], respond, { LODGE_SESSION: "r-env000" });
  expect(sent).toEqual(["r-env000", "r-opt000"]);
  expect(await invoke(["session", "status", "stopped"], respond)).toEqual(
    failure("lodge: name the session with --session or LODGE_SESSION\n"),
  );
});
test("steps_are_read_from_the_file_a_state_and_a_text_a_line", async () => {
  let sent: unknown;
  const file = cli.draft("steps.txt", "done Draw the form\n\nopen Wire the button\n");
  await invoke(["session", "steps", "--session", "r-000001", file], (body) => {
    sent = body;
    return RUN;
  });
  expect(sent).toEqual({
    project: "work",
    session: "r-000001",
    steps: [
      { state: "done", text: "Draw the form" },
      { state: "open", text: "Wire the button" },
    ],
  });
  const bad = cli.draft("bad.txt", "done\n");
  expect(await invoke(["session", "steps", "--session", "r-1", bad], () => RUN)).toEqual(
    failure(`lodge: ${bad}: line 1: a step is the state, a space, then the text\n`),
  );
});
test("usage_is_read_from_a_json_file_or_reported_unknown", async () => {
  const sent: unknown[] = [];
  const respond = (body: Record<string, unknown>) => {
    sent.push(body);
    return RUN;
  };
  const counts = { m: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } };
  const file = cli.draft("usage.json", JSON.stringify(counts));
  await invoke(["session", "usage", "--session", "r-1", "--claude-session", "c-1", file], respond);
  await invoke(["session", "usage", "--session", "r-1", "--unknown"], respond);
  expect(sent).toEqual([
    { project: "work", session: "r-1", claudeSession: "c-1", usage: counts },
    { project: "work", session: "r-1", claudeSession: null, usage: "unknown" },
  ]);
  const bad = cli.draft("bad.json", "{");
  expect(await invoke(["session", "usage", "--session", "r-1", bad], respond)).toEqual(
    failure(`lodge: ${bad}: not JSON\n`),
  );
});
test("list_prints_one_line_a_session_or_says_there_are_none", async () => {
  expect((await invoke(["session", "list"], () => [])).out).toBe("no sessions\n");
  let sent: unknown;
  const r = await invoke(["session", "list", "--task", "k-000001"], (body) => {
    sent = body;
    return [RUN];
  });
  expect(sent).toEqual({ project: "work", task: "k-000001" });
  expect(r.out).toBe("r-000001 · ended · claude-code on k-000001 · reported status: stopped\n");
});
test("show_strips_hidden_characters_from_what_the_session_reported", async () => {
  const run = {
    ...RUN,
    agent: "claude​-code",
    status: "ok‮​\u{e0069}",
    steps: [{ state: "do⁦ne", text: "x‮y\u{e0041}\nended by ada at T5" }],
    usage: [
      {
        claudeSession: "c\u001b[2J-1",
        usage: { "m​odel": { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } },
        at: "T3",
      },
    ],
  };
  const r = await invoke(["session", "show", "r-000001"], () => run);
  expect(r.out).toBe(
    [
      "r-000001 · ended · claude-code on k-000001 · reported status: ok",
      "started by ada at T1",
      "reported heartbeat at T2",
      "reported steps:",
      "  done · xy ended by ada at T5",
      "reported usage:",
      "  c[2J-1 at T3: model 1 in, 2 out, 3 cache read, 4 cache write",
      "ended by ada at T5",
      "",
    ].join("\n"),
  );
});
test("start_prints_the_agent_cleaned_as_the_server_recorded_it", async () => {
  const r = await invoke(["session", "start", "k-000001", "claude‮-code"], () => ({
    session: { ...RUN, agent: "claude‮-code", status: null, ended: null },
    token: "lodge_secret",
  }));
  expect(r.out.split("\n")[0]).toBe("started r-000001 · live · claude-code on k-000001");
});
test("artefact_show_prints_its_supplied_fields_cleaned", async () => {
  const version = {
    version: 1,
    size: 3,
    sha256: "0".repeat(64),
    mediaType: "x/y",
    by: "ag‮ent\u001b[2J",
    at: "T1",
    seq: 1,
  };
  const r = await invoke(["artefact", "show", "a-000001"], () => ({
    id: "a-000001",
    task: "k-000001",
    name: "pa​ge.html",
    kind: "mo‮ck",
    versions: [version],
  }));
  expect(r.out).toBe(
    [
      "a-000001 · mock · page.html · on k-000001 · 1 version",
      `  version 1 · 3 bytes · x/y · by agent[2J at T1 · sha256 ${"0".repeat(64)}`,
      "",
    ].join("\n"),
  );
});
