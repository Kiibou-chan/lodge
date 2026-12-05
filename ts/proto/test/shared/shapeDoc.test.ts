import { describe, expect, test } from "bun:test";
import { codeStyle } from "../../shared/shapeCode.ts";
import {
  declarationOf,
  docTags,
  fieldRow,
  namesNothing,
  pieceKind,
} from "../../shared/shapeDoc.ts";

const KNOWN = { steps: new Set(["s1", "s2"]), lines: new Set([7]) };
const NONE = { steps: new Set<string>(), lines: new Set<number>() };

describe("the tags under a name's description", () => {
  test("the step, the contract lines it serves in one tag, then where it is stored", () => {
    const step = { id: "s2", number: 2, sub: false, lines: [7, 8] };
    expect(docTags(step, "serialised puzzle data", KNOWN)).toEqual([
      { kind: "step", text: "Step 2", href: "#row-s2" },
      {
        kind: "lines",
        label: "Contract lines",
        lines: [
          { line: 7, href: "#line-7" },
          { line: 8, href: null },
        ],
      },
      { kind: "stored", text: "Stored in serialised puzzle data" },
    ]);
  });

  test("one line is Contract line, a subpart is Subpart", () => {
    const tags = docTags({ id: "s1", number: 3, sub: true, lines: [7] }, null, KNOWN);
    expect(tags[0]).toEqual({ kind: "step", text: "Subpart 3", href: "#row-s1" });
    expect(tags[1]).toMatchObject({ kind: "lines", label: "Contract line" });
  });

  test("a step or line the page does not hold is no link", () => {
    const tags = docTags({ id: "s2", number: 2, sub: false, lines: [7] }, null, NONE);
    expect(tags).toEqual([
      { kind: "step", text: "Step 2", href: null },
      { kind: "lines", label: "Contract line", lines: [{ line: 7, href: null }] },
    ]);
  });

  test("a name no step writes has only where it is stored, and none at all where neither", () => {
    expect(docTags(null, "a file", KNOWN)).toEqual([{ kind: "stored", text: "Stored in a file" }]);
    expect(docTags(null, null, KNOWN)).toEqual([]);
    expect(docTags({ id: "s1", number: 1, sub: false, lines: [] }, "", KNOWN)).toEqual([
      { kind: "step", text: "Step 1", href: "#row-s1" },
    ]);
  });
});

describe("whether a name's code has a type that names nothing", () => {
  const nothing = (ref: string) => ({ refused: ref });
  const found = (ref: string) =>
    ({ target: { side: "own", key: ref, path: "a.ts", name: ref } }) as const;
  const resolve = (ref: string) => (ref === "Cell" ? found(ref) : nothing(ref));
  const thing = (type: string) => ({
    bare: "Grid",
    name: "Grid",
    kind: "data" as const,
    signature: null,
    fields: [{ name: "cells", type, text: "" }],
    links: { takes: [], returns: [], uses: [] },
  });
  const style = codeStyle(null, null, null);

  test("only a type that does not resolve counts", () => {
    expect(namesNothing(thing("list of Cell"), style, resolve)).toBe(false);
    expect(namesNothing(thing("list of RuleRefId"), style, resolve)).toBe(true);
  });

  test("words that are not a type name nothing either way", () => {
    expect(namesNothing(thing("map of cell id to symbol"), style, resolve)).toBe(false);
  });
});

describe("a field as a row", () => {
  test("a type that parses is pieces in the language, with its description", () => {
    const row = fieldRow(
      { name: "cells", type: "list of Cell", text: "All the cells." },
      "typescript",
    );
    expect(row).toMatchObject({
      name: "cells",
      lead: "cells: ",
      tail: ";",
      text: "All the cells.",
      state: null,
    });
    expect(row.type).toEqual({ is: "pieces", pieces: [{ link: "Cell", text: "Cell" }, "[]"] });
    expect(fieldRow({ name: "cells", type: "list of Cell", text: "" }, "kotlin")).toMatchObject({
      lead: "val cells: ",
      tail: ",",
    });
    expect(fieldRow({ name: "cells", type: "list of Cell", text: "" }, "plain")).toMatchObject({
      lead: "cells (",
      tail: ")",
    });
  });

  test("words that are not a type show as words, marked as not yet a type", () => {
    const row = fieldRow(
      { name: "givens", type: "map of cell id to symbol", text: "The starting symbols." },
      "typescript",
    );
    expect(row.type).toEqual({ is: "words", words: "map of cell id to symbol" });
    expect(row.tail).toBe("");
    expect(
      fieldRow({ name: "givens", type: "map of cell id to symbol", text: "" }, "plain").type,
    ).toEqual({ is: "words", words: "map of cell id to symbol" });
  });

  test("a field with no type is unknown in code and has no type in plain words", () => {
    expect(fieldRow({ name: "x", text: "" }, "typescript").type).toEqual({
      is: "pieces",
      pieces: ["unknown"],
    });
    expect(fieldRow({ name: "x", text: "" }, "kotlin").type).toEqual({
      is: "pieces",
      pieces: ["Any"],
    });
    expect(fieldRow({ name: "x", text: "" }, "plain")).toMatchObject({
      lead: "x",
      tail: "",
      type: { is: "pieces", pieces: [] },
    });
  });

  test("a field taken out is a row without a type, and a new one carries its state", () => {
    expect(
      fieldRow({ name: "old", type: "text", text: "", state: "removed" }, "typescript"),
    ).toMatchObject({
      state: "removed",
      lead: "old",
      tail: "",
      type: { is: "pieces", pieces: [] },
    });
    expect(fieldRow({ name: "n", type: "text", text: "", state: "new" }, "typescript").state).toBe(
      "new",
    );
  });
});

describe("the line that opens a declaration", () => {
  test("a structure with fields opens and closes in the language", () => {
    expect(declarationOf("Grid", "typescript", true)).toEqual({
      open: "interface Grid {",
      close: "}",
    });
    expect(declarationOf("Grid", "kotlin", true)).toEqual({ open: "data class Grid(", close: ")" });
    expect(declarationOf("Grid", "plain", true)).toEqual({ open: "Grid holds", close: null });
  });

  test("a structure with no fields does not open a body", () => {
    expect(declarationOf("Problem", "typescript", false)).toEqual({
      open: "interface Problem",
      close: null,
    });
    expect(declarationOf("Problem", "kotlin", false)).toEqual({
      open: "class Problem",
      close: null,
    });
    expect(declarationOf("Problem", "plain", false)).toEqual({
      open: "Problem holds",
      close: null,
    });
  });
});

describe("what a type's name stands for", () => {
  test("a thing of the shape, of another plan, outside the code, or nothing", () => {
    const target = (side: "own" | "other" | "outside") => ({ target: { side } }) as never;
    expect(pieceKind(target("own"))).toBe("own");
    expect(pieceKind(target("other"))).toBe("other");
    expect(pieceKind(target("outside"))).toBe("outside");
    expect(pieceKind({ refused: "no such thing" })).toBe("nothing");
  });
});

describe("a blank type", () => {
  test("counts as no type", () => {
    for (const type of ["", "   "]) {
      const row = fieldRow({ name: "cells", type, text: "" }, "typescript");
      expect(row.type).toEqual({ is: "pieces", pieces: ["unknown"] });
    }
  });
});
