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
    "line 1: ## Blocking holds no finding and does not say No findings.; list its findings or write No findings. under it",
    "line 3: ## Important holds no finding and does not say No findings.; list its findings or write No findings. under it",
  ]);
});
test("no_findings_beside_a_finding_is_refused", () => {
  expect(problems("No findings.\n\n## Blocking\n- It crashes.")).toEqual([
    "line 1: No findings. outside ## Blocking, ## Important, and ## Minor in a review that has them; write it under each of them that has none",
  ]);
  expect(problems("## Important\n- One.\nNo findings.")).toEqual([
    "line 3: the review says No findings. and lists findings",
  ]);
});
test("text_under_a_severity_before_its_first_item_is_refused", () => {
  expect(problems("## Important\nThe button has no label.")).toEqual([
    "line 2: text under ## Important that is not a finding; a finding is a line starting - or a ### heading",
    "line 1: ## Important holds no finding and does not say No findings.; list its findings or write No findings. under it",
  ]);
  expect(problems("## Blocking\nNone.\n## Minor\n- A nit.")).toEqual([
    "line 2: text under ## Blocking that is not a finding; a finding is a line starting - or a ### heading",
    "line 1: ## Blocking holds no finding and does not say No findings.; list its findings or write No findings. under it",
  ]);
});
test("another_list_marker_under_a_severity_starts_a_finding", () => {
  for (const line of ["* It crashes.", "+ It crashes.", "1. It crashes.", "2) It crashes."])
    expect(parseFindings(`## Blocking\n- One.\n${line}`)).toEqual([
      { severity: "blocking", text: "One." },
      { severity: "blocking", text: "It crashes." },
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
    "## Critical",
    "## Major issues",
    "## Nits",
  ])
    expect(problems(`No findings.\n\n${heading}\n- It crashes.`)).toEqual([
      `line 3: '${heading.replace(/^#+ /u, "")}' looks like a severity heading; the severities are exactly ## Blocking, ## Important, and ## Minor`,
    ]);
});
test("a_severity_anywhere_but_its_one_heading_is_refused", () => {
  for (const [line, severity] of [
    ["# Important", "Important"],
    ["### Blocking", "Blocking"],
    [" ## Important", "Important"],
    ["## Imp ortant", "Important"],
    ["**Important**", "Important"],
    ["Important:", "Important"],
    ["&#73;mportant", "Important"],
    ["\uff29\uff4d\uff50\uff4f\uff52\uff54\uff41\uff4e\uff54", "Important"],
    ["\u0406mportant", "Important"],
    ["> ## Important", "Important"],
    ["- ## Blocking", "Blocking"],
    ["1. Minor", "Minor"],
    ["## I*mport*ant", "Important"],
  ])
    expect(problems(`No findings.\n${line}`)).toEqual([
      `line 2: a line that reads as ${severity}, which only the heading ## ${severity} at the start of a line gives`,
    ]);
});
test("a_level_three_severity_heading_under_another_severity_is_refused_not_demoted", () => {
  expect(problems("## Minor\n### Blocking\n- Data loss on upgrade.")).toEqual([
    "line 2: a line that reads as Blocking, which only the heading ## Blocking at the start of a line gives",
  ]);
});
test("a_heading_that_is_not_plain_ascii_or_accented_latin_is_refused", () => {
  for (const title of ["\u0412locking", "Imp&shy;ortant", "Notes &amp; more", "I-1 \u00b7 Notes"])
    expect(problems(`No findings.\n## ${title}`)).toEqual([
      "line 2: a heading holding & or a character other than plain ASCII and accented Latin letters; write headings in plain text",
    ]);
  expect(parseFindings("No findings.\n## R\u00e9sum\u00e9\n## Findings\n## Open issues")).toEqual(
    [],
  );
});
test("an_indented_heading_is_refused", () => {
  for (const line of ["    ## Blocking", "\t## Blocking", "    ## Summary"])
    expect(problems(`## Minor\n- A nit.\n\n${line}\n\n    - Data loss on upgrade.`)).toEqual([
      "line 4: a heading indented four or more spaces, which a page may read inside a list item; start headings at the line's start",
    ]);
});
test("a_table_cell_naming_a_severity_is_refused", () => {
  const text =
    "No findings.\n\n| Severity | Finding |\n|---|---|\n| Important | The token check is skipped. |";
  expect(problems(text)).toEqual([
    "line 5: a table cell that reads as Important; findings go under ## Important as - lines",
  ]);
});
test("an_html_heading_is_refused", () => {
  expect(problems("No findings.\n<h2>Important</h2>\n- It crashes.")).toEqual([
    "line 2: a line starting with an HTML tag, which a page may read as HTML; start lines with text",
  ]);
  expect(problems("No findings.\nText <H3 class=x>Notes</h3>")).toEqual([
    "line 2: an HTML heading; write headings with #",
  ]);
});
test("a_backtick_fence_with_a_backtick_after_it_is_refused", () => {
  expect(
    problems(
      "## Minor\nNo findings.\n```not a fence```\n## Important\n- The token check is skipped.\n```",
    ),
  ).toEqual([
    "line 3: a line of backticks with a backtick after them, which a page reads as inline code, not a code fence",
    "line 6: a code fence that is never closed",
  ]);
  expect(parseFindings("## Minor\n- A nit:\n~~~ a `b`\n## Blocking\n~~~")).toEqual([
    { severity: "minor", text: "A nit:" },
  ]);
});
test("a_code_fence_indented_four_or_more_spaces_is_refused", () => {
  expect(problems("## Minor\n- A nit.\n\n    ```\n## Blocking\n- hidden\n```")).toContain(
    "line 4: a code fence indented four or more spaces; indent it at most three",
  );
});
test("a_line_inside_an_indented_fence_that_is_indented_less_is_refused", () => {
  expect(problems("## Minor\n- nit:\n  ```\n## Blocking\n- Data loss on upgrade.\n```")).toEqual([
    "line 4: a line inside a code fence indented less than the fence; a page may end the fence there",
    "line 5: a line inside a code fence indented less than the fence; a page may end the fence there",
    "line 6: a line inside a code fence indented less than the fence; a page may end the fence there",
    "line 3: a code fence that is never closed",
  ]);
});
test("a_line_longer_than_the_bound_is_refused_by_its_length_alone", () => {
  const start = performance.now();
  const answer = problems(`## Minor\n## x${" ".repeat(200_000)}y\n- x${" ".repeat(200_000)}y`);
  const ms = performance.now() - start;
  console.log(`parseFindings on two lines of 200,000 spaces: ${ms} ms`);
  expect(answer).toEqual([
    "line 2: a line longer than 10000 characters",
    "line 3: a line longer than 10000 characters",
  ]);
  expect(ms).toBeLessThan(3 * 50);
});
test("a_line_at_the_bound_is_read_in_linear_time", () => {
  const start = performance.now();
  const answer = parseFindings(`No findings.\n## x${" ".repeat(9_990)}y\n- x${" ".repeat(9_990)}y`);
  const ms = performance.now() - start;
  console.log(`parseFindings on lines at the bound: ${ms} ms`);
  expect(answer).toEqual([]);
  expect(ms).toBeLessThan(3 * 10);
});
test("honest_headings_and_bullets_outside_the_severities_are_kept_and_not_counted", () => {
  const text = "## Must fix\n- not counted\n## Blocking\n- Counted.\n## Also seen\n- not counted";
  expect(parseFindings(text)).toEqual([{ severity: "blocking", text: "Counted." }]);
});
test("a_setext_heading_is_refused", () => {
  expect(problems("No findings.\n\nSummary\n========\n- It crashes.")).toEqual([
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
test("a_character_a_page_does_not_show_is_refused_with_its_line", () => {
  for (const [ch, name] of [
    ["\u200b", "U+200B"],
    ["\u202e", "U+202E"],
    ["\u00ad", "U+00AD"],
    ["\u0007", "U+0007"],
  ])
    expect(problems(`## Minor\n- A nit.\n##${ch} Important\n- It crashes.`)).toEqual([
      `line 3: a character a page does not show, ${name}`,
    ]);
  expect(parseFindings("\ufeff## Minor\n- A\tnit.")).toEqual([
    { severity: "minor", text: "A nit." },
  ]);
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
test("every_review_probe_that_hid_a_finding_is_refused", () => {
  const item = "- The token check is skipped.";
  for (const text of [
    `## Minor\nNo findings.\n\`\`\`not a fence\`\`\`\n## Important\n${item}\n\`\`\``,
    `No findings.\n\`​\`\`\n## Important\n${item}\n\`​\`\``,
    `## Blocking\nNo findings.\n## Іmportant\n${item}`,
    `## Important\nNo findings.\n## Вlocking\n${item}`,
    `## Blocking\nNo findings.\n## Ｉｍｐｏｒｔａｎｔ\n${item}`,
    `## Minor\nNo findings.\n## ‮tnatropmI‬\n${item}`,
    `## Minor\nNo findings.\n## &#73;mportant\n${item}`,
    `## Minor\nNo findings.\n## Imp&shy;ortant\n${item}`,
    `No findings.\n> ## Important\n> ${item}`,
    `No findings.\n\n| Severity | Finding |\n|---|---|\n| Important | The token check is skipped. |`,
    "## Minor\n- A nit.\n\n    ## Blocking\n\n    - Data loss on upgrade.",
    "## Minor\n- A nit.\n\n\t## Blocking\n\n\t- Data loss on upgrade.",
    "## Minor\n### Blocking\n- Data loss on upgrade.",
  ])
    expect(problems(text).length, text).toBeGreaterThan(0);
});
