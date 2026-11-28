import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const main = join(import.meta.dir, "../../src/main.ts");
const server = join(import.meta.dir, "../e2e/server.ts");
const cli = join(import.meta.dir, "../../src/cli/index.ts");
const pkg = join(import.meta.dir, "../../package.json");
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

// main.ts run in one child process whose fetch is the in-process test server; the child then
// prints the session as the server holds it. No socket is opened.
test("main_sends_the_hook_reports_to_the_server_lodge_server_names", () => {
  const folder = mkdtempSync(join(tmpdir(), "lodge-entrypoint-"));
  try {
    mkdirSync(join(folder, ".git"));
    const transcript = join(folder, "made-up.jsonl");
    writeFileSync(transcript, `${LINE}\n`);
    const script = `
      const { testServer } = await import(${JSON.stringify(server)});
      const { run } = await import(${JSON.stringify(cli)});
      const { version } = (await import(${JSON.stringify(pkg)})).default;
      const server = await testServer();
      await server.task("work", "k-000001", "Draw the form");
      const s = await server.startSession("work", "k-000001", "claude-code");
      const named = server.origin + "/work";
      globalThis.fetch = async (input, init) => server.fetch(new Request(input, init));
      Object.assign(process.env, { LODGE_SESSION: s.id, LODGE_TOKEN: s.token, LODGE_SERVER: named });
      process.argv = [process.execPath, ${JSON.stringify(main)}, "hook", "stop"];
      await import(${JSON.stringify(main)});
      const env = { LODGE_TOKEN: server.token, LODGE_SERVER: named };
      const io = { cwd: process.cwd(), env, fetch: server.fetch, version, err: () => {} };
      await run(["session", "show", s.id], { ...io, out: (text) => process.stdout.write(text) });
    `;
    const env: Record<string, string | undefined> = { ...process.env };
    delete env["CLAUDE_PROJECT_DIR"];
    const result = Bun.spawnSync([process.execPath, "--eval", script], {
      cwd: folder,
      env,
      stdin: Buffer.from(
        JSON.stringify({
          hook_event_name: "Stop",
          session_id: "claude-made-up-1",
          transcript_path: transcript,
          cwd: folder,
        }),
      ),
      stdout: "pipe",
      stderr: "pipe",
      timeout: 20000,
    });
    expect([result.exitCode, result.stderr.toString()]).toEqual([0, ""]);
    const shown = result.stdout.toString();
    expect(shown).toContain("reported status: stopped");
    expect(shown).toContain("model-large 3 in, 4 out, 5 cache read, 6 cache write");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
