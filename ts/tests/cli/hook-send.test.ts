import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hookSender } from "#cli";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});
function repository(url = "https://lodge.test"): string {
  const root = mkdtempSync(join(tmpdir(), "lodge-hook-send-"));
  roots.push(root);
  mkdirSync(join(root, ".git"));
  writeFileSync(join(root, ".lodge.toml"), `[server]\nurl = "${url}"\nproject = "work"\n`);
  return root;
}
const VERSIONED = { "Lodge-Version": "test" };
function recording(answer = () => Response.json({ result: null }, { headers: VERSIONED })) {
  const seen: { url: string; auth: string | null; body: unknown }[] = [];
  const fetch = async (request: Request) => {
    seen.push({
      url: request.url,
      auth: request.headers.get("Authorization"),
      body: await request.json(),
    });
    return answer();
  };
  return { seen, fetch };
}
const session = "r-abc123";
const heartbeat = { kind: "heartbeat", session } as const;
const NAMED = { LODGE_SERVER: "https://lodge.test/work" };

test("hook_sender_sends_each_report_on_its_wire_operation_to_lodge_server", async () => {
  const r = recording();
  const env = { ...NAMED, CLAUDE_PROJECT_DIR: repository("https://decoy.test") };
  const send = hookSender({ fetch: r.fetch, version: "test", env });
  await send(heartbeat, "made-up-token");
  await send({ kind: "status", session, status: "stopped" }, "made-up-token");
  await send({ kind: "usage", session, claudeSession: "c-1", usage: "unknown" }, null);
  await send({ kind: "end", session, claudeSession: "c-1" }, null);
  expect(r.seen).toEqual([
    {
      url: "https://lodge.test/api/v1/session-heartbeat",
      auth: "Bearer made-up-token",
      body: { project: "work", session },
    },
    {
      url: "https://lodge.test/api/v1/session-status",
      auth: "Bearer made-up-token",
      body: { project: "work", session, status: "stopped" },
    },
    {
      url: "https://lodge.test/api/v1/session-usage",
      auth: null,
      body: { project: "work", session, claudeSession: "c-1", usage: "unknown" },
    },
    {
      url: "https://lodge.test/api/v1/session-end",
      auth: null,
      body: { project: "work", session, claudeSession: "c-1" },
    },
  ]);
});

test("hook_sender_falls_back_to_the_settings_of_the_claude_project_folder", async () => {
  const r = recording();
  const env = { CLAUDE_PROJECT_DIR: repository() };
  await hookSender({ fetch: r.fetch, version: "test", env })(heartbeat, null);
  expect(r.seen.map((s) => s.url)).toEqual(["https://lodge.test/api/v1/session-heartbeat"]);
});

test.each([
  ["neither LODGE_SERVER nor CLAUDE_PROJECT_DIR", {}],
  ["a project folder that names no server", { CLAUDE_PROJECT_DIR: "/synthetic/missing" }],
  ["a relative project folder", { CLAUDE_PROJECT_DIR: "work" }],
  ["a malformed LODGE_SERVER", { LODGE_SERVER: "https://lodge.test" }],
])("hook_sender_rejects_and_sends_nothing_given_%s", async (_name, env) => {
  const r = recording();
  const send = hookSender({ fetch: r.fetch, version: "test", env });
  await expect(send(heartbeat, null)).rejects.toThrow();
  expect(r.seen).toEqual([]);
});

test("hook_sender_does_not_fall_back_when_lodge_server_is_malformed", async () => {
  const r = recording();
  const env = { LODGE_SERVER: "https://lodge.test/", CLAUDE_PROJECT_DIR: repository() };
  const send = hookSender({ fetch: r.fetch, version: "test", env });
  await expect(send(heartbeat, null)).rejects.toThrow();
  expect(r.seen).toEqual([]);
});

test("hook_sender_gives_every_send_of_one_process_one_deadline", async () => {
  const hanging = (request: Request) =>
    new Promise<Response>((_, reject) =>
      request.signal.addEventListener("abort", () => reject(new Error("aborted"))),
    );
  const send = hookSender({ fetch: hanging, version: "test", env: NAMED, timeoutMs: 150 });
  const started = Date.now();
  await expect(send(heartbeat, null)).rejects.toThrow();
  await expect(send(heartbeat, null)).rejects.toThrow();
  const took = Date.now() - started;
  expect(took).toBeGreaterThanOrEqual(140);
  expect(took).toBeLessThan(290);
});

// An in-process server whose answer is a stream of spaces that stops after 1 MiB.
function flooding(length: string | null) {
  const counted = { pulled: 0, cancelled: false };
  const fetch = async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (counted.pulled >= 1024 * 1024) return controller.close();
        counted.pulled += 16 * 1024;
        controller.enqueue(new Uint8Array(16 * 1024).fill(32));
      },
      cancel() {
        counted.cancelled = true;
      },
    });
    const headers: Record<string, string> = { ...VERSIONED };
    if (length !== null) headers["Content-Length"] = length;
    return new Response(body, { headers });
  };
  return { counted, fetch };
}
test("hook_sender_reads_at_most_64_kib_of_an_answer", async () => {
  const server = flooding(null);
  const send = hookSender({ fetch: server.fetch, version: "test", env: NAMED });
  await expect(send(heartbeat, null)).rejects.toThrow();
  expect(server.counted.pulled).toBeLessThanOrEqual(96 * 1024);
  expect(server.counted.cancelled).toBe(true);
});
test("hook_sender_refuses_an_answer_announced_above_64_kib_without_reading_it", async () => {
  const server = flooding(String(1024 * 1024));
  const send = hookSender({ fetch: server.fetch, version: "test", env: NAMED });
  await expect(send(heartbeat, null)).rejects.toThrow();
  expect(server.counted.pulled).toBeLessThanOrEqual(32 * 1024);
});
test("hook_sender_hands_on_an_answer_within_the_bound_whole", async () => {
  const padded = () =>
    Response.json({ result: null, padding: " ".repeat(60 * 1024) }, { headers: VERSIONED });
  const r = recording(padded);
  await hookSender({ fetch: r.fetch, version: "test", env: NAMED })(heartbeat, null);
  expect(r.seen).toHaveLength(1);
});

test("hook_sender_sends_a_cloud_reply_and_session_less_usage", async () => {
  const r = recording();
  const send = hookSender({ fetch: r.fetch, version: "test", env: NAMED });
  await send({ kind: "reply", claudeSession: "session_01abc", text: "Done." }, null);
  await send(
    { kind: "usage", session: null, claudeSession: "session_01abc", usage: "unknown" },
    null,
  );
  expect(r.seen).toEqual([
    {
      url: "https://lodge.test/api/v1/session-reply",
      auth: null,
      body: { project: "work", claudeSession: "session_01abc", text: "Done." },
    },
    {
      url: "https://lodge.test/api/v1/session-usage",
      auth: null,
      body: { project: "work", session: null, claudeSession: "session_01abc", usage: "unknown" },
    },
  ]);
});
