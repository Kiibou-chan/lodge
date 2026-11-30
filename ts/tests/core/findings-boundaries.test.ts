import { expect, test } from "bun:test";
import { parseFindings } from "#core";

const problems = (text: string) =>
  (parseFindings(text) as readonly { readonly message: string }[]).map((p) => p.message);

test("a_heading_spelling_a_severity_with_ascii_look_alikes_is_refused", () => {
  for (const title of [
    "lmportant",
    "B1ocking",
    "|mportant",
    "Mlnor",
    "rninor",
    "Crit1cal",
    "Maj0r",
  ])
    expect(problems(`No findings.\n\n## ${title}\n- It crashes.`)).toEqual([
      `line 3: '${title}' looks like a severity heading; the severities are exactly ## Blocking, ## Important, and ## Minor`,
    ]);
});
test("plain_headings_and_the_severities_are_not_taken_for_look_alikes", () => {
  const plain = [
    "# Review",
    "## Findings",
    "## Open issues",
    "## Summary",
    "## Details",
    "## All done",
  ];
  const text = `${plain.join("\n")}\n## Blocking\n- a\n## Important\n- b\n## Minor\n- c\n## Overall\n`;
  expect(parseFindings(text)).toEqual([
    { severity: "blocking", text: "a" },
    { severity: "important", text: "b" },
    { severity: "minor", text: "c" },
  ]);
});
test("a_list_line_after_a_line_that_may_end_the_list_is_a_finding_or_refused", () => {
  expect(parseFindings("## Minor\n- a\n\nText.\n  - b\n")).toEqual([
    { severity: "minor", text: "a" },
    { severity: "minor", text: "b" },
  ]);
  expect(parseFindings("## Minor\n- a\n```\nx\n```\n  - b\n")).toEqual([
    { severity: "minor", text: "a" },
    { severity: "minor", text: "b" },
  ]);
  expect(problems("## Minor\n- a\n> A quote.\n  - b\n")).toEqual([
    "line 4: a list line after a line less indented than the finding's text, which a page may read as a new finding or as part of the last; put a blank line before that line or indent it",
  ]);
  expect(parseFindings("## Minor\n- a\n\n  Text.\n  - b\n")).toEqual([
    { severity: "minor", text: "a" },
  ]);
});
