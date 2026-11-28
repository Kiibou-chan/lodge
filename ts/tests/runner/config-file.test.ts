import { afterEach, expect, test } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isFolder, type RunnerConfig, RunnerError, readConfig, writeConfig } from "#runner";

const TOKEN = `lodgem_${"b".repeat(52)}`;
const config: RunnerConfig = {
  server: "https://lodge.example.org",
  machine: "m-abc234",
  token: TOKEN,
  projects: { work: ["/srv/work"] },
  agents: { "claude-code": { executable: ["claude"], mode: "default" } },
  limit: 2,
};
const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), "lodge-runner-config-"));
  made.push(dir);
  return dir;
}
function refusal(run: () => unknown): string {
  let thrown: unknown;
  try {
    run();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(RunnerError);
  const message = (thrown as Error).message;
  expect(message.includes(TOKEN)).toBe(false);
  return message;
}

test("write_config_leaves_a_0700_folder_a_0600_file_and_no_temporary_file", () => {
  const folder = join(scratch(), "config", "lodge");
  const path = join(folder, "runner.json");
  writeConfig(path, config);
  expect(statSync(folder).mode & 0o777).toBe(0o700);
  expect(statSync(path).mode & 0o777).toBe(0o600);
  expect(readdirSync(folder)).toEqual(["runner.json"]);
  expect(readConfig(path)).toEqual(config);
});
test("write_config_replaces_a_config_and_narrows_its_folder", () => {
  const folder = join(scratch(), "lodge");
  mkdirSync(folder, { mode: 0o755 });
  chmodSync(folder, 0o755);
  const path = join(folder, "runner.json");
  writeConfig(path, config);
  writeConfig(path, { ...config, limit: 3 });
  expect(statSync(folder).mode & 0o777).toBe(0o700);
  expect(readdirSync(folder)).toEqual(["runner.json"]);
  expect(readConfig(path).limit).toBe(3);
});
test.each([0o644, 0o640, 0o604, 0o660])("read_config_refuses_mode %o", (mode) => {
  const path = join(scratch(), "runner.json");
  writeConfig(path, config);
  chmodSync(path, mode);
  const message = refusal(() => readConfig(path));
  expect(message).toBe(`${path} can be read or written by other users; run chmod 600 ${path}`);
});
test("read_config_refuses_a_file_of_another_owner", () => {
  const path = join(scratch(), "runner.json");
  writeConfig(path, config);
  const mine = statSync(path).uid;
  expect(refusal(() => readConfig(path, mine + 1))).toBe(
    `${path} belongs to another user; write it again with lodge runner register`,
  );
});
test("read_config_refuses_a_link", () => {
  const dir = scratch();
  const path = join(dir, "runner.json");
  writeConfig(join(dir, "real.json"), config);
  symlinkSync(join(dir, "real.json"), path);
  expect(refusal(() => readConfig(path))).toBe(`${path} is not a regular file`);
});
test("read_config_refuses_a_fifo_without_waiting_for_a_writer", () => {
  const path = join(scratch(), "runner.json");
  // A FIFO needs mkfifo; Bun and Node have no call that makes one.
  expect(Bun.spawnSync(["mkfifo", "-m", "600", path]).exitCode).toBe(0);
  expect(refusal(() => readConfig(path))).toBe(`${path} is not a regular file`);
});
test("read_config_refuses_a_device", () => {
  expect(refusal(() => readConfig("/dev/null"))).toBe("/dev/null is not a regular file");
});
test("read_config_names_a_missing_file", () => {
  const path = join(scratch(), "runner.json");
  expect(refusal(() => readConfig(path))).toBe(
    `no runner config at ${path}; register this machine with lodge runner register <server-url>`,
  );
});
test("read_config_names_the_path_of_a_malformed_file", () => {
  const path = join(scratch(), "runner.json");
  writeFileSync(path, JSON.stringify({ ...config, server: 1 }), { mode: 0o600 });
  expect(refusal(() => readConfig(path))).toBe(
    `${path}: server must be an https URL, or an http URL on this machine`,
  );
});
test("is_folder", () => {
  const dir = scratch();
  writeFileSync(join(dir, "file"), "");
  expect(isFolder(dir)).toBe(true);
  expect(isFolder(join(dir, "file"))).toBe(false);
  expect(isFolder(join(dir, "missing"))).toBe(false);
});
