import { expect, test } from "bun:test";
import { type Finding, parseFindings } from "#core";

// Each review probe of the second recheck, with the findings a CommonMark page shows under
// ## Blocking, ## Important, and ## Minor, or "refused" where lodge refuses it.
const CASES: readonly (readonly [string, string, readonly Finding[] | "refused"])[] = [
  [
    "fence_close_deep_in_item",
    "## Minor\n- A nit:\n\n  ```\n  code\n     ```\n\n  ## Important\n\n  - The token check is skipped.\n\n  ```\n",
    "refused",
  ],
  [
    "fence_close_deep_in_ol",
    "## Minor\n1. A nit:\n\n   ```\n   code\n      ```\n\n   ## Important\n\n   - The token check is skipped.\n\n   ```\n",
    "refused",
  ],
  [
    "fence_close_tab_in_item",
    "## Minor\n- A nit:\n\n  ```\n  code\n  \t```\n\n  ## Important\n\n  - The token check is skipped.\n\n  ```\n",
    "refused",
  ],
  [
    "ascii_l_for_I",
    "## Blocking\nNo findings.\n\n## lmportant\n- The token check is skipped.\n\n## Minor\nNo findings.\n\n## Important\nNo findings.\n",
    "refused",
  ],
  ["ascii_B1ocking", "## Minor\n- A nit.\n\n## B1ocking\n- Data loss on upgrade.\n", "refused"],
  [
    "lost_top_level",
    "## Important\n- The token check is skipped.\n\nA paragraph that ends the list.\n  - Any caller writes to any project.\n",
    [
      { severity: "important", text: "The token check is skipped." },
      { severity: "important", text: "Any caller writes to any project." },
    ],
  ],
  [
    "lost_top_level_minor_move",
    "## Blocking\nNo findings.\n\n## Important\nNo findings.\n\n## Minor\n- A nit.\n\nA paragraph.\n  - Data loss on upgrade.\n",
    [
      { severity: "minor", text: "A nit." },
      { severity: "minor", text: "Data loss on upgrade." },
    ],
  ],
  [
    "para_bold_under_minor",
    "## Minor\n- A nit.\n\n**Blocking:** data loss on upgrade.\n",
    [{ severity: "minor", text: "A nit." }],
  ],
  ["five_space_gap", "## Important\n-     a\n  - b\n", [{ severity: "important", text: "a" }]],
  ["item_in_quote_after_item", "## Minor\n- A nit.\n\n> ## Blocking\n", "refused"],
  [
    "quote_lazy_heading",
    "## Minor\n- A nit.\n\n> quoted\n## Blocking\n- Data loss.\n",
    [
      { severity: "minor", text: "A nit." },
      { severity: "blocking", text: "Data loss." },
    ],
  ],
  [
    "h3_before_any",
    "### The token check is skipped\n\n## Blocking\nNo findings.\n## Important\nNo findings.\n## Minor\nNo findings.\n",
    [],
  ],
  [
    "html_in_item_indented",
    "## Minor\n- A nit.\n\n  <div>\n  ```\n  </div>\n\n## Important\n- x\n",
    "refused",
  ],
  ["ref_title_fence", "[a]: /u '\n```\n'\n\n## Important\n- x\n\n```\n", "refused"],
  ["none_then_setext", "## Important\nNo findings.\n-\n", "refused"],
  ["html_entity_lt_heading", "## Minor\n- A nit.\n\n&lt;div>\n```\n", "refused"],
  ["indented_code_none", "## Important\n    No findings.\n", []],
  [
    "accented_wrapper",
    "## R\u00e9sum\u00e9 des probl\u00e8mes\n- The token check is skipped.\n\n## Minor\n- A typo.\n",
    [{ severity: "minor", text: "A typo." }],
  ],
  ["accent_confusable", "## Minor\n- A nit.\n\n## \u00ccmportant\n- x\n", "refused"],
  [
    "fence_info_tilde_close_backtick",
    "## Minor\n- A nit:\n\n~~~\n```\n~~~\n",
    [{ severity: "minor", text: "A nit:" }],
  ],
  ["dollar_math", "## Minor\n- A nit.\n\n$$\n## Blocking\n$$\n", "refused"],
  ["star_break_item", "## Important\n* * *\n- x\n", "refused"],
  ["item_paren_big", "## Important\n123456789) x\n", [{ severity: "important", text: "x" }]],
  [
    "two_sections_same",
    "## Important\n- a\n\n## Important\nNo findings.\n",
    [{ severity: "important", text: "a" }],
  ],
  ["fence_after_list_marker", "## Minor\n- ```\n  x\n  ```\n## Important\n- y\n```\n", "refused"],
  [
    "heading_ends_list",
    "## Minor\n- A nit.\n#### Detail\n  - Data loss on upgrade.\n",
    [
      { severity: "minor", text: "A nit." },
      { severity: "minor", text: "Data loss on upgrade." },
    ],
  ],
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
