import { describe, expect, test } from "bun:test";
import { declarationOf, docTags, fieldRow, pieceKind } from "../../shared/shapeDoc.ts";

describe("the tags under a name's description", () => {
  test("the step and each line of the contract it serves, then where it is stored", () => {
    expect(docTags({ id: "s2", number: 2, lines: [7, 8] }, "serialised puzzle data")).toEqual([
      { kind: "step", text: "Step 2", step: "s2" },
      { kind: "line", text: "L7", line: 7 },
      { kind: "line", text: "L8", line: 8 },
      { kind: "stored", text: "Stored in serialised puzzle data" },
    ]);
  });

  test("a name no step writes has only where it is stored, and none at all where neither", () => {
    expect(docTags(null, "a file")).toEqual([{ kind: "stored", text: "Stored in a file" }]);
    expect(docTags(null, null)).toEqual([]);
    expect(docTags({ id: "s1", number: 1, lines: [] }, "")).toEqual([
      { kind: "step", text: "Step 1", step: "s1" },
    ]);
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
