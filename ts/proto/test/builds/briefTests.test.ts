import { expect, test } from "bun:test";
import { buildPages } from "../../server/builds/pages.ts";
import { memoryJournal } from "./fixtures.ts";

test("the brief tells the builder what to do where no test command is approved", async () => {
  const pages = buildPages({
    journal: memoryJournal().journal,
    rules: () => [],
  } as unknown as Parameters<typeof buildPages>[0]);
  const brief = (await pages.brief("garden")).join("\n");
  expect(brief).toContain("No test command has been proposed yet. Propose one with `tests-with`.");
});
