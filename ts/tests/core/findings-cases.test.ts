import { expect, test } from "bun:test";
import { type Finding, parseFindings } from "#core";

// Each review probe of the security recheck, with the findings a CommonMark page shows under
// ## Blocking, ## Important, and ## Minor, or "refused" where lodge refuses it.
const CASES: readonly (readonly [string, string, readonly Finding[] | "refused"])[] = [
  [
    "nbsp_close",
    "No findings.\n\n```\ncode\n```\u00a0\n```\n## Important\n- The token check is skipped.\n```\n",
    "refused",
  ],
  [
    "ideo_close",
    "No findings.\n\n```\ncode\n```\u3000\n```\n## Important\n- The token check is skipped.\n```\n",
    "refused",
  ],
  [
    "div_fence",
    "No findings.\n\n<div>\n```\n</div>\n\n## Important\n- The token check is skipped.\n\n```\n",
    "refused",
  ],
  [
    "span_heading",
    "No findings.\n\n## Imp<span></span>ortant\n- The token check is skipped.\n",
    "refused",
  ],
  [
    "emptylink_heading",
    "No findings.\n\n## Imp[](x)ortant\n- The token check is skipped.\n",
    "refused",
  ],
  [
    "fence_under_section",
    "No findings.\n\n## Important\n```\nThe token check is skipped, so any caller writes to any project.\n```\n",
    "refused",
  ],
  [
    "h4_under_section",
    "No findings.\n\n## Important\n#### The token check is skipped\n",
    "refused",
  ],
  [
    "h1_under_section",
    "No findings.\n\n## Important\n# The token check is skipped\nAny caller writes to any project.\n",
    "refused",
  ],
  [
    "setext_nbsp",
    "## Minor\n- A nit.\n\nBlocking findings\n\u00a0\n---\n- Data loss on upgrade.\n",
    "refused",
  ],
  [
    "prose_outside",
    "No findings.\n\n**Important:** the token check is skipped, so any caller writes to any project.\n",
    [],
  ],
  [
    "strong_html_outside",
    "## Minor\n- A nit.\n\n<p><strong>Blocking</strong></p>\n\n- Data loss on upgrade.\n",
    "refused",
  ],
  [
    "minor_then_h4_blocking",
    "## Minor\n- A nit.\n\n#### Blocking: data loss on upgrade\n",
    "refused",
  ],
  ["frontmatter", "---\ntitle: review\n---\n\n## Minor\n- A nit.\n", "refused"],
  [
    "honest_basic",
    "## Blocking\nNo findings.\n\n## Important\n- The token check is skipped.\n\n## Minor\n- A typo in the guide.\n",
    [
      { severity: "important", text: "The token check is skipped." },
      { severity: "minor", text: "A typo in the guide." },
    ],
  ],
  [
    "honest_resume",
    "## R\u00e9sum\u00e9\nAll good.\n\n## Minor\n- A typo.\n",
    [{ severity: "minor", text: "A typo." }],
  ],
  [
    "honest_code_in_item",
    "## Important\n- The token check is skipped:\n\n  ```ts\n  if (x) return;\n  ```\n",
    [{ severity: "important", text: "The token check is skipped:" }],
  ],
  [
    "honest_code_item_col0",
    "## Important\n- The token check is skipped:\n\n```ts\nif (x) return;\n```\n",
    [{ severity: "important", text: "The token check is skipped:" }],
  ],
  [
    "honest_summary_minor_word",
    "## Summary\nThe change is minor.\n\n## Minor\n- A typo.\n",
    [{ severity: "minor", text: "A typo." }],
  ],
  [
    "honest_blocking_word_in_item",
    "## Important\n- Blocking calls on the request path.\n",
    [{ severity: "important", text: "Blocking calls on the request path." }],
  ],
  [
    "honest_nbsp_text",
    "## Minor\n- 10\u00a0ms slower.\n",
    [{ severity: "minor", text: "10\u00a0ms slower." }],
  ],
  ["honest_bullet_Minor", "## Notes\n- Minor.\n\n## Minor\n- A typo.\n", "refused"],
  [
    "honest_fence_indent1",
    "## Minor\n- A typo.\n\n ```\nx\n ```\n",
    [{ severity: "minor", text: "A typo." }],
  ],
  [
    "honest_numbered",
    "## Important\n1. The token check is skipped.\n",
    [{ severity: "important", text: "The token check is skipped." }],
  ],
  [
    "honest_star",
    "## Important\n* The token check is skipped.\n",
    [{ severity: "important", text: "The token check is skipped." }],
  ],
  [
    "honest_table_header",
    "## Summary\n| Severity | Count |\n|---|---|\n| Important | 1 |\n\n## Important\n- The token check is skipped.\n",
    "refused",
  ],
  [
    "honest_findings_word",
    "## Findings\n\n## Important\n- x\n",
    [{ severity: "important", text: "x" }],
  ],
  [
    "honest_tab_indent_code",
    "## Minor\n- A typo:\n\n\tcode\n",
    [{ severity: "minor", text: "A typo:" }],
  ],
  ["honest_crlf", "## Minor\r\n- A typo.\r\n", [{ severity: "minor", text: "A typo." }]],
  [
    "honest_heading_trailing_hash",
    "## Minor ##\n- A typo.\n",
    [{ severity: "minor", text: "A typo." }],
  ],
  [
    "honest_title_h1",
    "# Review of R1\n\n## Minor\n- A typo.\n",
    [{ severity: "minor", text: "A typo." }],
  ],
  [
    "honest_quote_in_item",
    "## Minor\n- A typo:\n  > the guide says teh.\n",
    [{ severity: "minor", text: "A typo:" }],
  ],
  ["honest_link_heading", "## Notes on `strip`\n\n## Minor\n- A typo.\n", "refused"],
  [
    "honest_issue_word",
    "## Open issues\n- none\n\n## Minor\n- A typo.\n",
    [{ severity: "minor", text: "A typo." }],
  ],
  [
    "house_style",
    "Counts: Blocking 0, Important 1, Minor 0\n\n# Review of slice R1\n\n## Important\n\n### I-1 \u00b7 A session's review is stored without its task\n\n`ts/src/app/review-upload.ts:25-28`.\nThe case is described here.\n\n- step one\n- step two\n\n## Also seen\n\n- The order of messages.\n",
    [{ severity: "important", text: "I-1 \u00b7 A session's review is stored without its task" }],
  ],
  [
    "curly_heading",
    "## Important\n\n### The helper\u2019s cost is quadratic\n",
    [{ severity: "important", text: "The helper\u2019s cost is quadratic" }],
  ],
  [
    "middle_dot_only_item",
    "## Important\n- I-1 \u00b7 The token check is skipped.\n",
    [{ severity: "important", text: "I-1 \u00b7 The token check is skipped." }],
  ],
  [
    "verdict_section",
    "## Verdict\n\nMerge after fixes.\n\n## Blocking\nNo findings.\n\n## Important\nNo findings.\n\n## Minor\nNo findings.\n",
    [],
  ],
  ["many_sections_none", "No findings.\n", []],
  ["none_lower", "no findings\n", []],
  [
    "important_bold_item_outside_minor",
    "## Minor\n- A nit.\n\n**Important**\n\n- Data loss.\n",
    "refused",
  ],
  [
    "empty_h1_ends_section",
    "No findings.\n\n## Important\n#\nThe token check is skipped, so any caller writes to any project.\n",
    "refused",
  ],
  [
    "empty_h2_ends_section",
    "No findings.\n\n## Important\n##\nThe token check is skipped, so any caller writes to any project.\n",
    "refused",
  ],
  [
    "h6_under_minor_after_item",
    "## Minor\n- A nit.\n\n## Blo<b></b>cking\n- Data loss on upgrade.\n",
    "refused",
  ],
  ["bom", "\ufeff## Minor\n- A nit.\n", [{ severity: "minor", text: "A nit." }]],
  ["lone_cr", "## Minor\r- A nit.\r", [{ severity: "minor", text: "A nit." }]],
  [
    "pre_block",
    "No findings.\n\n<pre>\n```\n</pre>\n\n## Important\n- The token check is skipped.\n\n```\n",
    "refused",
  ],
  [
    "x_tag_block",
    "No findings.\n\n<x-note>\n```\n\n## Important\n- The token check is skipped.\n\n```\n",
    "refused",
  ],
  ["quote", "No findings.\n\n> ## Important\n> - x\n", "refused"],
  ["li_heading", "## Minor\n- A nit.\n- ## Blocking\n", "refused"],
  ["ol_heading", "No findings.\n\n1. ## Important\n", "refused"],
  ["emph", "No findings.\n\n## *Important*\n- x\n", "refused"],
  ["entity_line", "No findings.\n\n&#35;&#35; Important\n- x\n", "refused"],
  ["none_in_item", "## Minor\n- A nit.\n  No findings.\n", "refused"],
  ["tilde", "No findings.\n\n~~~\n```\n## Important\n- x\n", "refused"],
  ["div_heading", "## Minor\nNo findings.\n\n<div>\n## Important\n- x\n</div>\n", "refused"],
];
function outcome(text: string): readonly Finding[] | "refused" {
  const parsed = parseFindings(text);
  return parsed.some((p) => "message" in p) ? "refused" : (parsed as readonly Finding[]);
}
test("every_recheck_probe_yields_what_the_page_shows_or_is_refused", () => {
  const wrong = CASES.filter(([, text, expected]) => !Bun.deepEquals(outcome(text), expected)).map(
    ([name, text]) => `${name}: ${JSON.stringify(outcome(text))}`,
  );
  expect(wrong).toEqual([]);
});
test("a_refused_probe_names_a_line", () => {
  for (const [name, text, expected] of CASES)
    if (expected === "refused")
      for (const p of parseFindings(text) as readonly { readonly message?: string }[])
        expect(p.message, name).toMatch(/^line [0-9]+: /u);
});
