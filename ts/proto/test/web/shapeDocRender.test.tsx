/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { codeStyle } from "../../shared/shapeCode.ts";
import { docTags } from "../../shared/shapeDoc.ts";
import type { Resolved } from "../../shared/shapeRefs.ts";
import "./jsx.ts";
import { html, text } from "./vdom.ts";

const { Declaration } = await import("../../web/screens/shape/code/Declaration.tsx");
const { NothingKey } = await import("../../web/screens/shape/code/NothingKey.tsx");
const { DocTags } = await import("../../web/screens/shape/code/DocTags.tsx");

const own = (name: string): Resolved => ({
  target: { side: "own", key: `a.ts:${name}`, path: "a.ts", name },
});
const graph = {
  names: new Map(),
  resolve: (ref: string): Resolved => (ref === "Cell" ? own(ref) : { refused: ref }),
};
const style = codeStyle(null, null, null);
const draw = (fields: { name: string; type?: string; text: string }[]) =>
  html(<Declaration name="Grid" fields={fields} style={style} graph={graph} go={() => {}} />);

describe("a data structure's declaration", () => {
  test("with no fields it says so and opens no brace", () => {
    const shown = draw([]);
    expect(text(shown)).toContain("No fields written yet");
    expect(shown).not.toContain("{");
  });

  test("words that are not a type show with Not yet a type", () => {
    const shown = draw([{ name: "givens", type: "map of cell id to symbol", text: "" }]);
    expect(shown).toContain("map of cell id to symbol");
    expect(text(shown)).toContain("Not yet a type");
  });

  test("a name that names nothing has its mark, a name the shape defines is a link", () => {
    const shown = draw([
      { name: "rule", type: "RuleRefId", text: "" },
      { name: "cells", type: "list of Cell", text: "" },
    ]);
    expect(shown).toMatch(/<span class="code-type" data-nothing[^>]*>RuleRefId<\/span>/);
    expect(shown).toMatch(/<button[^>]*data-link[^>]*>Cell<\/button>/);
  });
});

describe("the tags under a description", () => {
  const step = { id: "s2", number: 2, sub: false, lines: [7, 8] };
  const tagsFor = (anchors: { steps: string[]; lines: number[] }) =>
    html(
      <DocTags
        tags={docTags(step, null, { steps: new Set(anchors.steps), lines: new Set(anchors.lines) })}
      />,
    );

  test("a tag is a link exactly where its step or line exists", () => {
    const shown = tagsFor({ steps: ["s2"], lines: [7] });
    expect(shown).toContain('<a href="#row-s2">Step 2</a>');
    expect(shown).toContain('<a href="#line-7">7</a>');
    expect(shown).not.toContain("#line-8");
    expect(text(shown)).toContain("Contract lines 7, 8");
  });

  test("with nothing on the page, no tag is a link", () => {
    const shown = tagsFor({ steps: [], lines: [] });
    expect(shown).not.toContain("<a ");
    expect(text(shown)).toContain("Step 2");
  });
});

describe("the line about the dashed mark", () => {
  test("shows once, only where a type names nothing", () => {
    expect(text(html(<NothingKey shown={true} />))).toBe("Dashed: names nothing in this shape yet");
    expect(html(<NothingKey shown={false} />)).toBe("");
  });
});
