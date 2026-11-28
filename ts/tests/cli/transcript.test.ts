import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readTranscripts } from "#cli";

// The main transcript alone, as readTranscripts reads it when there are no subagents.
async function readTranscript(path: string, home: string, largest?: number) {
  const bounds = largest === undefined ? undefined : { largest, files: 0, total: largest };
  const texts = await readTranscripts(path, home, bounds);
  return texts === null ? null : (texts[0] ?? null);
}

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});
function folder() {
  const root = mkdtempSync(join(tmpdir(), "lodge-transcript-"));
  roots.push(root);
  return root;
}
const LINE = '{"type":"assistant","message":{"id":"msg_1","model":"model-large"}}\n';

test("transcript_reads_a_file_as_text", async () => {
  const root = folder();
  writeFileSync(join(root, "one.jsonl"), LINE);
  expect(await readTranscript(join(root, "one.jsonl"), "/synthetic/home")).toBe(LINE);
});

test("transcript_expands_a_leading_tilde_to_the_home_folder", async () => {
  const root = folder();
  mkdirSync(join(root, "projects"));
  writeFileSync(join(root, "projects/one.jsonl"), LINE);
  expect(await readTranscript("~/projects/one.jsonl", root)).toBe(LINE);
});

test("transcript_keeps_readable_lines_around_bytes_that_are_not_utf8", async () => {
  const root = folder();
  writeFileSync(
    join(root, "one.jsonl"),
    Buffer.concat([Buffer.from(LINE), Buffer.from([0xff, 0xfe, 0x0a]), Buffer.from(LINE)]),
  );
  const text = await readTranscript(join(root, "one.jsonl"), "/synthetic/home");
  expect(text?.split("\n")).toEqual([LINE.trimEnd(), "��", LINE.trimEnd(), ""]);
});

test("transcript_is_null_when_it_cannot_be_read", async () => {
  const root = folder();
  mkdirSync(join(root, "folder.jsonl"));
  symlinkSync(join(root, "missing.jsonl"), join(root, "dangling.jsonl"));
  for (const path of ["missing.jsonl", "folder.jsonl", "dangling.jsonl"])
    expect(await readTranscript(join(root, path), "/synthetic/home")).toBeNull();
  expect(await readTranscript("", "/synthetic/home")).toBeNull();
  expect(await readTranscript("relative/one.jsonl", root)).toBeNull();
});

test("transcript_is_null_for_a_named_pipe_rather_than_waiting_on_it", async () => {
  const root = folder();
  const pipe = join(root, "pipe.jsonl");
  const made = Bun.spawnSync(["mkfifo", pipe]);
  if (made.exitCode !== 0) return;
  expect(await readTranscript(pipe, "/synthetic/home")).toBeNull();
});

test("transcript_is_null_unless_its_name_ends_in_jsonl", async () => {
  const root = folder();
  for (const name of ["notes.txt", "one.jsonl.bak", "jsonl", "settings.json"]) {
    writeFileSync(join(root, name), LINE);
    expect(await readTranscript(join(root, name), "/synthetic/home")).toBeNull();
  }
});

test("transcript_is_null_above_its_size_bound", async () => {
  const root = folder();
  writeFileSync(join(root, "one.jsonl"), LINE);
  expect(await readTranscript(join(root, "one.jsonl"), "/synthetic/home", LINE.length)).toBe(LINE);
  expect(
    await readTranscript(join(root, "one.jsonl"), "/synthetic/home", LINE.length - 1),
  ).toBeNull();
});

test("transcript_follows_a_link_to_a_file", async () => {
  const root = folder();
  writeFileSync(join(root, "real.jsonl"), LINE);
  symlinkSync(join(root, "real.jsonl"), join(root, "link.jsonl"));
  expect(await readTranscript(join(root, "link.jsonl"), "/synthetic/home")).toBe(LINE);
});

test("transcript_is_null_for_a_bare_tilde", async () => {
  const root = folder();
  for (const path of ["~", "~/", "~.jsonl", "~other/one.jsonl"])
    expect(await readTranscript(path, root)).toBeNull();
});
