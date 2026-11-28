import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readTranscript } from "#cli";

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
