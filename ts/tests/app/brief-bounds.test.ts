import { expect, test } from "bun:test";
import { briefText, taskBrief } from "#app";
import { ADA, PLAN, world } from "./brief-world.ts";

test("a_long_single_line_field_is_cut_at_500_characters_with_lodges_mark", async () => {
  const { ports } = await world({ title: "a".repeat(600), name: `${"n".repeat(510)}.md` });
  const text = briefText(await taskBrief(ports, "work", ADA, PLAN));
  expect(text).toContain(
    `\ntitle | ${"a".repeat(500)}\nlodge cut 100 characters of this field; lodge task show k-aaaaaa prints it whole\nassigned to | ada\n`,
  );
  expect(text).toContain(
    `\n  name | ${"n".repeat(500)}\n  lodge cut 13 characters of this field; lodge artefact show a-aaaaaa prints it whole\n`,
  );
});
test("a_long_text_is_cut_at_4000_characters_with_lodges_mark", async () => {
  const { ports } = await world({ text: `${"x".repeat(3990)}\n${"y".repeat(20)}\nlast line\n` });
  const text = briefText(await taskBrief(ports, "work", ADA, PLAN));
  expect(text).toContain(
    `\ntext:\n  | ${"x".repeat(3990)}\n  | ${"y".repeat(10)}\n  lodge cut 19 characters of this field; lodge task show k-aaaaaa prints it whole\n\n## Parent\n`,
  );
});
test("the_brief_is_cut_at_50000_characters_after_a_whole_line_with_lodges_mark", async () => {
  const { ports } = await world();
  const brief = await taskBrief(ports, "work", ADA, PLAN);
  const [thread] = brief.threads;
  if (!thread) throw new Error("the world has threads");
  const threads = Array.from({ length: 40 }, (_, i) => ({
    ...thread,
    id: `q-${String(i).padStart(6, "0")}`,
    messages: [{ ...thread.messages[0], text: "z".repeat(3000) }] as typeof thread.messages,
    byPerson: [false],
  }));
  const text = briefText({ ...brief, threads });
  const lines = text.split("\n");
  expect([...text].length).toBeLessThanOrEqual(50000);
  expect(text.startsWith("# Brief for task k-aaaaaa\n")).toBe(true);
  expect(text).toContain("\n## Task\nk-aaaaaa · open · plan\ntitle | Port the reader\n");
  expect(lines.at(-2)).toMatch(
    /^lodge cut the brief at 50000 characters, leaving out the \d+ lines after this one; lodge thread, lodge session show, and lodge task show print what they held$/u,
  );
  expect(lines.at(-1)).toBe("");
});
test("a_tab_in_a_supplied_text_stays_after_the_bar_of_its_own_line", async () => {
  const { ports } = await world({ text: "\tfirst\n\t## Task\n" });
  const text = briefText(await taskBrief(ports, "work", ADA, PLAN));
  expect(text).toContain("\ntext:\n  | \tfirst\n  | \t## Task\n");
  expect(text.split("\n").filter((line) => line.startsWith("## Task"))).toHaveLength(1);
});
