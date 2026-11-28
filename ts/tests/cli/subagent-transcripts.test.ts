import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readTranscripts } from "#cli";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});
const MAIN = '{"message":{"id":"msg_main"}}\n';
const line = (name: string) => `{"message":{"id":"msg_${name}"}}\n`;
// A main transcript at <root>/s-1.jsonl and its subagents' at <root>/s-1/subagents/*.jsonl.
function session(agents: Readonly<Record<string, string>> = {}) {
  const root = mkdtempSync(join(tmpdir(), "lodge-subagents-"));
  roots.push(root);
  writeFileSync(join(root, "s-1.jsonl"), MAIN);
  const folder = join(root, "s-1", "subagents");
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(agents)) writeFileSync(join(folder, name), text);
  return { main: join(root, "s-1.jsonl"), root, folder };
}
const HOME = "/synthetic/home";

test("transcripts_are_the_main_one_then_each_subagent_transcript", async () => {
  const s = session({ "agent-b.jsonl": line("b"), "agent-a.jsonl": line("a"), "notes.txt": "x" });
  expect(await readTranscripts(s.main, HOME)).toEqual([MAIN, line("a"), line("b")]);
});
test("transcripts_are_the_main_one_alone_without_a_subagents_folder", async () => {
  const s = session();
  rmSync(join(s.root, "s-1"), { recursive: true });
  expect(await readTranscripts(s.main, HOME)).toEqual([MAIN]);
});
test("transcripts_are_null_without_the_main_one", async () => {
  const s = session({ "agent-a.jsonl": line("a") });
  rmSync(s.main);
  expect(await readTranscripts(s.main, HOME)).toBeNull();
});
test("transcripts_are_null_when_the_main_one_is_a_fifo_or_a_link_to_one", async () => {
  const s = session();
  rmSync(s.main);
  expect(Bun.spawnSync(["mkfifo", s.main]).exitCode).toBe(0);
  expect(await readTranscripts(s.main, HOME)).toBeNull();
  const linked = join(s.root, "linked.jsonl");
  symlinkSync(s.main, linked);
  expect(await readTranscripts(linked, HOME)).toBeNull();
}, 2000);
test("transcripts_follow_no_link_in_the_subagents_folder", async () => {
  const s = session({ "agent-a.jsonl": line("a") });
  writeFileSync(join(s.root, "elsewhere.jsonl"), line("elsewhere"));
  symlinkSync(join(s.root, "elsewhere.jsonl"), join(s.folder, "agent-link.jsonl"));
  mkdirSync(join(s.folder, "agent-folder.jsonl"));
  expect(Bun.spawnSync(["mkfifo", join(s.folder, "agent-pipe.jsonl")]).exitCode).toBe(0);
  expect(await readTranscripts(s.main, HOME)).toEqual([MAIN, line("a")]);
});
test("transcripts_follow_no_link_to_a_subagents_folder", async () => {
  const s = session({ "agent-a.jsonl": line("a") });
  const linked = join(s.root, "s-2");
  writeFileSync(`${linked}.jsonl`, MAIN);
  mkdirSync(linked);
  symlinkSync(s.folder, join(linked, "subagents"));
  expect(await readTranscripts(`${linked}.jsonl`, HOME)).toEqual([MAIN]);
});
test("transcripts_are_null_past_the_file_count_the_size_bound_or_the_total_budget", async () => {
  const s = session({ "agent-a.jsonl": line("a"), "agent-b.jsonl": line("b") });
  const bounds = { largest: 1024, files: 2, total: 4096 };
  expect(await readTranscripts(s.main, HOME, bounds)).toHaveLength(3);
  expect(await readTranscripts(s.main, HOME, { ...bounds, files: 1 })).toBeNull();
  expect(await readTranscripts(s.main, HOME, { ...bounds, largest: MAIN.length })).toHaveLength(3);
  writeFileSync(join(s.folder, "agent-b.jsonl"), MAIN + line("b"));
  expect(await readTranscripts(s.main, HOME, { ...bounds, largest: MAIN.length })).toBeNull();
  writeFileSync(join(s.folder, "agent-b.jsonl"), line("b"));
  const total = MAIN.length + 2 * line("a").length;
  expect(await readTranscripts(s.main, HOME, { ...bounds, total })).toHaveLength(3);
  expect(await readTranscripts(s.main, HOME, { ...bounds, total: total - 1 })).toBeNull();
});
test("transcripts_read_at_most_the_bound_whatever_the_file_size_says", async () => {
  const s = session();
  symlinkSync("/proc/self/maps", join(s.root, "proc.jsonl"));
  expect(
    await readTranscripts(join(s.root, "proc.jsonl"), HOME, { largest: 10, files: 1, total: 10 }),
  ).toBeNull();
});
