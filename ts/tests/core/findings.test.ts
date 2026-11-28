import { expect, test } from "bun:test";
import { parseFindings } from "#core";

const problems = (text: string) =>
  (parseFindings(text) as readonly { readonly message: string }[]).map((p) => p.message);

test("a_review_with_one_important_item_parses", () => {
  const text =
    "# Review of the page\n\nLooks close.\n\n## Important\n\n- The button has no label.\n";
  expect(parseFindings(text)).toEqual([
    { severity: "important", text: "The button has no label." },
  ]);
});
test("items_under_each_severity_keep_their_severity_and_level_three_headings_are_items", () => {
  const text = [
    "## Blocking",
    "### The upload loses its last byte",
    "Details on two lines,",
    "and not a finding of their own.",
    "## Important",
    "- First.",
    "  - a nested point of the first",
    "- Second.",
    "## minor",
    "",
    "- A nit.",
    "## Summary",
    "- a summary point, not a finding",
  ].join("\n");
  expect(parseFindings(text)).toEqual([
    { severity: "blocking", text: "The upload loses its last byte" },
    { severity: "important", text: "First." },
    { severity: "important", text: "Second." },
    { severity: "minor", text: "A nit." },
  ]);
});
test("no_findings_alone_or_under_a_heading_is_zero_findings", () => {
  expect(parseFindings("No findings.")).toEqual([]);
  expect(parseFindings("# Review\n\nRead it twice.\n\n## Blocking\n\nNo findings.\n")).toEqual([]);
  expect(parseFindings("## Blocking\nNo findings.\n## Minor\n- A nit.")).toEqual([
    { severity: "minor", text: "A nit." },
  ]);
});
test("a_review_that_neither_lists_findings_nor_says_none_is_refused", () => {
  expect(problems("Looks fine to me.")).toEqual([
    "the review lists no findings and does not say No findings.",
  ]);
  expect(problems("## Blocking\n\n## Important\n")).toEqual([
    "the review lists no findings and does not say No findings.",
  ]);
});
test("no_findings_beside_a_finding_is_refused", () => {
  expect(problems("No findings.\n\n## Blocking\n- It crashes.")).toEqual([
    "line 1: the review says No findings. and lists findings",
  ]);
  expect(problems("## Important\n- One.\nNo findings.")).toEqual([
    "line 3: the review says No findings. and lists findings",
  ]);
});
test("text_under_a_severity_before_its_first_item_is_refused", () => {
  expect(problems("## Important\nThe button has no label.")).toEqual([
    "line 2: text under ## Important that is not a finding; a finding is a line starting - or a ### heading",
  ]);
  expect(problems("## Blocking\nNone.\n## Minor\n- A nit.")).toEqual([
    "line 2: text under ## Blocking that is not a finding; a finding is a line starting - or a ### heading",
  ]);
});
test("another_list_marker_under_a_severity_is_refused", () => {
  for (const line of ["* It crashes.", "+ It crashes.", "1. It crashes.", "2) It crashes."])
    expect(problems(`## Blocking\n- One.\n${line}`)).toEqual([
      "line 3: a finding starts with - or ###, not another list marker",
    ]);
});
test("an_empty_finding_is_refused", () => {
  expect(problems("## Minor\n- \n")).toEqual(["line 2: an empty finding"]);
  expect(problems("## Minor\n###\n")).toEqual(["line 2: an empty finding"]);
});
test("a_heading_that_looks_like_a_severity_is_refused", () => {
  for (const heading of [
    "## Blockers",
    "## Blocking issues",
    "# Important",
    "### Minor",
    "## Critical",
    "## Findings",
    "## Major issues",
    "## Nits",
  ])
    expect(problems(`No findings.\n\n${heading}\n- It crashes.`)).toEqual([
      `line 3: '${heading.replace(/^#+ /u, "")}' looks like a severity heading; the severities are exactly ## Blocking, ## Important, and ## Minor`,
    ]);
});
test("a_setext_heading_is_refused", () => {
  expect(problems("No findings.\n\nBlocking\n========\n- It crashes.")).toEqual([
    "line 4: a heading underlined with = or -; write headings with #",
  ]);
  expect(parseFindings("## Minor\n- A nit.\n\n---\n")).toEqual([
    { severity: "minor", text: "A nit." },
  ]);
});
test("a_heading_inside_a_code_fence_is_text", () => {
  const text = "## Blocking\n- It renders:\n```md\n## Minor\n- quoted\n```\n- Second.";
  expect(parseFindings(text)).toEqual([
    { severity: "blocking", text: "It renders:" },
    { severity: "blocking", text: "Second." },
  ]);
});
test("an_unclosed_code_fence_is_refused", () => {
  expect(problems("## Minor\n- A nit.\n~~~\n## Blocking\n- hidden")).toEqual([
    "line 3: a code fence that is never closed",
  ]);
});
test("an_html_comment_is_refused", () => {
  expect(problems("## Blocking\n- One.\n<!--\n## Minor\n-->")).toContain(
    "line 3: an HTML comment, which a page does not show",
  );
});
test("hidden_characters_are_cleaned_before_reading", () => {
  const text = "\ufeff##\u200b Imp\u200dortant\n- The\u202e button\tlabel.";
  expect(parseFindings(text)).toEqual([{ severity: "important", text: "The button label." }]);
});
test("a_line_break_a_page_does_not_show_is_refused", () => {
  for (const ch of ["\u2028", "\u2029", "\u0085", "\v", "\f", "\u001c"])
    expect(problems(`## Minor\n- A nit.${ch}## Blocking`)).toEqual([
      "line 2: a line break other than a newline, which a page does not show",
    ]);
  expect(parseFindings("## Minor\r\n- A nit.\r\n")).toEqual([
    { severity: "minor", text: "A nit." },
  ]);
});
test("text_that_is_not_utf_8_is_refused", () => {
  expect(problems("## Minor\n- A nit \udc80.")).toEqual(["line 2: bytes that are not UTF-8"]);
});
test("a_fence_closes_only_on_a_bare_fence_of_its_own_kind", () => {
  const text = "## Blocking\n- One:\n```md\n```js\n## Summary\n~~~\n```\n- Two.";
  expect(parseFindings(text)).toEqual([
    { severity: "blocking", text: "One:" },
    { severity: "blocking", text: "Two." },
  ]);
});
