import { expect, test } from "bun:test";
import { type Finding, parseFindings, REVIEW_LIMITS } from "#core";

const problems = (text: string) =>
  (parseFindings(text) as readonly { readonly message?: string }[]).map((p) => p.message);
const items = (count: number) =>
  `## Minor\n${Array.from({ length: count }, (_, i) => `- Nit ${i}.`).join("\n")}`;

test("a_review_lists_at_most_two_hundred_findings", () => {
  expect(REVIEW_LIMITS.findings).toBe(200);
  expect(parseFindings(items(200))).toHaveLength(200);
  expect(problems(items(201))).toEqual([
    "the review lists 201 findings; a review lists at most 200",
  ]);
});
test("emoji_joiners_and_selectors_in_a_finding_are_accepted", () => {
  const found = parseFindings("## Minor\n- The \u{1f9d1}‍\u{1f4bb} icon ❤️ is cropped.");
  expect((found as readonly Finding[]).map((f) => f.severity)).toEqual(["minor"]);
});
test("a_severity_spelled_through_inline_html_or_an_empty_link_is_refused", () => {
  for (const line of ["**Imp<b></b>ortant**", "Imp[](x)ortant"])
    expect(problems(`No findings.\n${line}`)).toEqual([
      "line 2: a line that reads as Important, which only the heading ## Important at the start of a line gives",
    ]);
});
test("front_matter_is_refused_with_its_own_reason", () => {
  expect(problems("---\ntitle: r\n---\n\n## Minor\n- A nit.")[0]).toBe(
    "line 1: front matter, which a page shows as a rule and a heading; start with the review's text",
  );
});
test("a_list_under_a_heading_finding_is_its_text", () => {
  expect(parseFindings("## Important\n### I-1 One\n- step\n- step\n### I-2 Two")).toEqual([
    { severity: "important", text: "I-1 One" },
    { severity: "important", text: "I-2 Two" },
  ]);
});
test("a_list_line_indented_less_than_a_findings_text_starts_a_finding", () => {
  expect(parseFindings("## Minor\n10.  One\n  - Two\n       - three")).toEqual([
    { severity: "minor", text: "One" },
    { severity: "minor", text: "Two" },
  ]);
});
test("a_level_four_heading_after_a_finding_is_its_text", () => {
  expect(parseFindings("## Minor\n- A nit.\n#### Detail\nmore")).toEqual([
    { severity: "minor", text: "A nit." },
  ]);
});
test("a_fence_closes_on_a_tab_after_its_marks", () => {
  expect(parseFindings("## Minor\n- A nit:\n```\ncode\n```\t\n- Two.")).toEqual([
    { severity: "minor", text: "A nit:" },
    { severity: "minor", text: "Two." },
  ]);
});
test("an_html_block_after_a_quote_or_list_marker_is_refused", () => {
  for (const line of ["  - <div>", "> <pre>", "1. </x-note>", "   <?php"])
    expect(problems(`## Minor\n- A nit.\n${line}`)).toEqual([
      "line 3: a line starting with an HTML tag, which a page may read as HTML; start lines with text",
    ]);
});
test("text_after_a_sections_no_findings_is_refused", () => {
  expect(problems("## Blocking\nNo findings.\nThe token check is skipped.")).toEqual([
    "line 3: text under ## Blocking that is not a finding; a finding is a line starting - or a ### heading",
  ]);
  expect(problems("## Blocking\nNo findings.\n- The token check is skipped.")).toEqual([
    "line 3: a finding under ## Blocking after its No findings.",
  ]);
});
