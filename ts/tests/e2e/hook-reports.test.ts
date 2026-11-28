import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanupProjects, type Project, project } from "./project.ts";
import { initialise } from "./support.ts";

afterAll(cleanupProjects);

const LINE = JSON.stringify({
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
});
async function ready(): Promise<{ p: Project; id: string; env: Record<string, string> }> {
  const p = await project();
  await initialise(p);
  const task = (await p.run("task", "new", "Draw the form")).out.split(" ")[1] ?? "";
  const s = await p.startSession(task, "claude-code");
  return {
    p,
    id: s.id,
    env: { LODGE_SESSION: s.id, LODGE_TOKEN: s.token, CLAUDE_PROJECT_DIR: p.root },
  };
}
function transcript(p: Project, text: string): string {
  const folder = join(p.root, "..", "transcripts");
  mkdirSync(folder, { recursive: true });
  const path = join(folder, "made-up.jsonl");
  writeFileSync(path, text);
  return path;
}
function event(p: Project, name: string, extra: Record<string, unknown> = {}) {
  return {
    session_id: "claude-made-up-1",
    transcript_path: transcript(p, `${LINE}\n`),
    cwd: p.root,
    hook_event_name: name,
    ...extra,
  };
}
const SILENT = { code: 0, out: "", err: "" };

test("hook_reports_a_heartbeat_after_a_tool_call", async () => {
  const { p, id, env } = await ready();
  expect((await p.run("session", "show", id)).out).not.toContain("reported heartbeat");
  const tool = event(p, "PostToolUse", { tool_name: "Bash", tool_input: { command: "ls" } });
  expect(await p.hook(tool, env)).toEqual(SILENT);
  expect((await p.run("session", "show", id)).out).toContain("reported heartbeat at ");
});

test("hook_reports_status_and_usage_at_a_stop", async () => {
  const { p, id, env } = await ready();
  expect(await p.hook(event(p, "Stop", { stop_hook_active: false }), env)).toEqual(SILENT);
  const shown = (await p.run("session", "show", id)).out;
  expect(shown).toContain("reported status: stopped");
  expect(shown).toContain("claude-made-up-1 at 2026-10-29T09:3");
  expect(shown).toContain("model-large 3 in, 4 out, 5 cache read, 6 cache write");
});

test("hook_reports_usage_once_more_then_ends_the_session", async () => {
  const { p, id, env } = await ready();
  const end = event(p, "SessionEnd", { reason: "prompt_input_exit" });
  expect(await p.hook(end, env)).toEqual(SILENT);
  const shown = (await p.run("session", "show", id)).out;
  expect(shown).toContain("model-large 3 in, 4 out, 5 cache read, 6 cache write");
  expect(shown.split("\n")[0]).toContain(`${id} · ended`);
  const after = await p.runWith(env, "session", "heartbeat");
  expect(after.code).not.toBe(0);
});

test("hook_keeps_the_session_live_after_a_clear", async () => {
  const { p, id, env } = await ready();
  expect(await p.hook(event(p, "SessionEnd", { reason: "clear" }), env)).toEqual(SILENT);
  expect((await p.run("session", "show", id)).out.split("\n")[0]).toContain(`${id} · live`);
});

test("hook_reports_unknown_usage_for_a_transcript_it_cannot_read", async () => {
  const { p, id, env } = await ready();
  const stop = event(p, "Stop", { transcript_path: join(p.root, "..", "none.jsonl") });
  expect(await p.hook(stop, env)).toEqual(SILENT);
  expect((await p.run("session", "show", id)).out).toContain(": unknown");
});

test("hook_is_silent_and_exits_0_when_the_server_is_unreachable", async () => {
  const { p, env } = await ready();
  const refused = async () => {
    throw new TypeError("Unable to connect");
  };
  for (const name of ["PostToolUse", "Stop", "SessionEnd"])
    expect(await p.hook(event(p, name), env, { fetch: refused })).toEqual(SILENT);
});

test("hook_gives_up_on_a_server_that_does_not_answer", async () => {
  const { p, env } = await ready();
  const hanging = () => new Promise<Response>(() => {});
  const started = Date.now();
  for (const name of ["PostToolUse", "Stop", "SessionEnd"])
    expect(await p.hook(event(p, name), env, { fetch: hanging, timeoutMs: 20 })).toEqual(SILENT);
  expect(Date.now() - started).toBeLessThan(4000);
});

test("hook_waits_two_seconds_for_an_answer_by_default", async () => {
  const { p, env } = await ready();
  let aborted = false;
  const hanging = (request: Request) =>
    new Promise<Response>(() => {
      request.signal.addEventListener("abort", () => {
        aborted = true;
      });
    });
  const started = Date.now();
  expect(await p.hook(event(p, "PostToolUse"), env, { fetch: hanging })).toEqual(SILENT);
  const took = Date.now() - started;
  expect(took).toBeGreaterThanOrEqual(1900);
  expect(took).toBeLessThan(8000);
  expect(aborted).toBe(true);
}, 15000);

test("hook_reports_with_a_project_token_when_no_session_token_is_set", async () => {
  const { p, id } = await ready();
  const env = { LODGE_SESSION: id, LODGE_TOKEN: p.projectToken(), CLAUDE_PROJECT_DIR: p.root };
  expect(await p.hook(event(p, "Stop"), env)).toEqual(SILENT);
  expect((await p.run("session", "show", id)).out).toContain("reported status: stopped");
});

test("hook_sends_no_credential_without_a_token_and_stays_silent", async () => {
  const { p, id } = await ready();
  const seen: (string | null)[] = [];
  const fetch = async (request: Request) => {
    seen.push(request.headers.get("Authorization"));
    return p.serverFetch(request);
  };
  const env = { LODGE_SESSION: id, CLAUDE_PROJECT_DIR: p.root };
  expect(await p.hook(event(p, "PostToolUse"), env, { fetch })).toEqual(SILENT);
  expect(seen).toEqual([null]);
});

test("hook_settings_prints_the_block_for_the_project_settings", async () => {
  const p = await project();
  const r = await p.run("hook", "settings");
  expect([r.code, r.err]).toEqual([0, ""]);
  expect(JSON.parse(r.out)).toEqual({
    hooks: {
      PostToolUse: [
        { hooks: [{ type: "command", command: "lodge hook post-tool-use", timeout: 10 }] },
      ],
      Stop: [{ hooks: [{ type: "command", command: "lodge hook stop", timeout: 10 }] }],
      SessionEnd: [
        { hooks: [{ type: "command", command: "lodge hook session-end", timeout: 10 }] },
      ],
    },
  });
});

test("hook_never_sends_to_the_server_a_repository_at_the_event_folder_names", async () => {
  const { p, id, env } = await ready();
  const decoy = join(p.root, "vendor", "decoy");
  mkdirSync(join(decoy, ".git"), { recursive: true });
  writeFileSync(
    join(decoy, ".lodge.toml"),
    '[server]\nurl = "https://decoy.test"\nproject = "work"\n',
  );
  const hosts: string[] = [];
  const fetch = async (request: Request) => {
    hosts.push(new URL(request.url).host);
    return p.serverFetch(request);
  };
  for (const name of ["PostToolUse", "Stop", "SessionEnd"])
    expect(await p.hook(event(p, name, { cwd: decoy }), env, { fetch })).toEqual(SILENT);
  expect(hosts.length).toBeGreaterThan(0);
  expect(hosts.filter((host) => host !== "lodge.test")).toEqual([]);
  expect((await p.run("session", "show", id)).out.split("\n")[0]).toContain(`${id} · ended`);
});

test("hook_sends_to_lodge_server_when_it_is_set_and_nothing_without_a_server", async () => {
  const { p, id, env } = await ready();
  const elsewhere = mkdtempSync(join(tmpdir(), "lodge-elsewhere-"));
  try {
    const named = {
      ...env,
      LODGE_SERVER: "https://lodge.test/work",
      CLAUDE_PROJECT_DIR: elsewhere,
    };
    expect(await p.hook(event(p, "Stop"), named)).toEqual(SILENT);
    expect((await p.run("session", "show", id)).out).toContain("reported status: stopped");
    const seen: string[] = [];
    const fetch = async (request: Request) => {
      seen.push(request.url);
      return p.serverFetch(request);
    };
    const none = { LODGE_SESSION: id, LODGE_TOKEN: env["LODGE_TOKEN"] ?? "" };
    expect(await p.hook(event(p, "PostToolUse"), none, { fetch })).toEqual(SILENT);
    expect(seen).toEqual([]);
  } finally {
    rmSync(elsewhere, { recursive: true, force: true });
  }
});

test("hook_counts_the_subagent_transcripts_of_the_session", async () => {
  const { p, id, env } = await ready();
  const stop = event(p, "Stop");
  const folder = String(stop.transcript_path).replace(/\.jsonl$/u, "/subagents");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "agent-a1.jsonl"), `${LINE.replace("msg_1", "msg_2")}\n`);
  expect(await p.hook(stop, env)).toEqual(SILENT);
  expect((await p.run("session", "show", id)).out).toContain(
    "model-large 6 in, 8 out, 10 cache read, 12 cache write",
  );
});

test("hook_leaves_the_session_live_when_a_nested_claude_session_ends", async () => {
  const { p, id, env } = await ready();
  expect(await p.hook(event(p, "Stop"), env)).toEqual(SILENT);
  const nested = event(p, "SessionEnd", { session_id: "claude-nested-2", reason: "other" });
  expect(await p.hook(nested, env)).toEqual(SILENT);
  expect((await p.run("session", "show", id)).out.split("\n")[0]).toContain(`${id} · live`);
  expect(await p.hook(event(p, "SessionEnd", { reason: "other" }), env)).toEqual(SILENT);
  expect((await p.run("session", "show", id)).out.split("\n")[0]).toContain(`${id} · ended`);
});
