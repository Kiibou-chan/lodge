import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hookSender } from "#cli";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});
function repository(): string {
  const root = mkdtempSync(join(tmpdir(), "lodge-hook-send-"));
  roots.push(root);
  mkdirSync(join(root, ".git"));
  writeFileSync(
    join(root, ".lodge.toml"),
    '[server]\nurl = "https://lodge.test"\nproject = "work"\n',
  );
  return root;
}
function recording() {
  const seen: { url: string; auth: string | null; body: unknown }[] = [];
  const fetch = async (request: Request) => {
    seen.push({
      url: request.url,
      auth: request.headers.get("Authorization"),
      body: await request.json(),
    });
    return Response.json({ result: null }, { headers: { "Lodge-Version": "test" } });
  };
  return { seen, fetch };
}

test("hook_sender_sends_each_report_on_its_wire_operation", async () => {
  const root = repository();
  const r = recording();
  const send = hookSender({ fetch: r.fetch, version: "test", cwd: null });
  const session = "r-abc123";
  await send({ kind: "heartbeat", session }, "made-up-token", root);
  await send({ kind: "status", session, status: "stopped" }, "made-up-token", root);
  await send({ kind: "usage", session, claudeSession: "c-1", usage: "unknown" }, null, root);
  await send({ kind: "end", session }, null, join(root, "deeper"));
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
      body: { project: "work", session },
    },
  ]);
});

test("hook_sender_falls_back_to_the_process_folder", async () => {
  const root = repository();
  const r = recording();
  await hookSender({ fetch: r.fetch, version: "test", cwd: root })(
    { kind: "heartbeat", session: "r-abc123" },
    null,
    null,
  );
  expect(r.seen.map((s) => s.url)).toEqual(["https://lodge.test/api/v1/session-heartbeat"]);
  await hookSender({ fetch: r.fetch, version: "test", cwd: null })(
    { kind: "heartbeat", session: "r-abc123" },
    null,
    null,
  );
  expect(r.seen).toHaveLength(1);
});

test("hook_sender_rejects_where_no_server_is_named", async () => {
  const r = recording();
  const send = hookSender({ fetch: r.fetch, version: "test", cwd: null });
  await expect(
    send({ kind: "heartbeat", session: "r-abc123" }, null, "/synthetic/missing"),
  ).rejects.toThrow();
  expect(r.seen).toEqual([]);
});
