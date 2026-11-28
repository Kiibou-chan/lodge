import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { folderSettings } from "#cli";

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function folder(settings: string | null): string {
  const dir = mkdtempSync(join(tmpdir(), "lodge-folder-settings-"));
  made.push(dir);
  if (settings !== null) writeFileSync(join(dir, ".lodge.toml"), settings);
  return dir;
}

test("folder_settings_answer_the_server_and_project", async () => {
  expect(
    await folderSettings(
      folder('[server]\nurl = "https://lodge.example.org/"\nproject = "work"\n'),
    ),
  ).toEqual({ server: "https://lodge.example.org", project: "work" });
});
test("folder_settings_answer_null_without_a_lodge_toml", async () => {
  expect(await folderSettings(folder(null))).toBeNull();
});
test("folder_settings_answer_null_without_a_server", async () => {
  expect(await folderSettings(folder('[hook]\nfrozen = ["docs/*.md"]\n'))).toBeNull();
});
test.each([
  "[server",
  '[server]\nurl = "http://lodge.example.org"\nproject = "work"\n',
  "[other]\n",
])("folder_settings_answer_null_for_a_malformed_lodge_toml %#", async (text) => {
  expect(await folderSettings(folder(text))).toBeNull();
});
test("folder_settings_answer_null_for_an_unreadable_lodge_toml", async () => {
  const dir = folder(null);
  mkdirSync(join(dir, ".lodge.toml"));
  expect(await folderSettings(dir)).toBeNull();
});
