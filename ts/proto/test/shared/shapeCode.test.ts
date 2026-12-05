import { describe, expect, test } from "bun:test";
import {
  codeStyle,
  docLines,
  fieldPieces,
  linesText,
  templateRefusal,
} from "../../shared/shapeCode.ts";
import { bareName } from "../../shared/shapeRefs.ts";
import { refsNote, signatureBrief, stubLines } from "../../shared/shapeStub.ts";
import { parseType } from "../../shared/shapeTerms.ts";
import type { Field, Signature } from "../../shared/shapeTypes.ts";

const type = (text: string) => {
  const found = parseType(text);
  if (!("term" in found)) throw new Error(found.refused);
  return found.term;
};
const add: Signature = {
  params: [
    { name: "seed", type: type("Seed") },
    { name: "tray", type: type("list of text") },
  ],
  returns: type("id of Seed, or none"),
  fails: ["Full", "Duplicate"],
  later: true,
};
const fields: readonly Field[] = [
  { name: "name", type: "text", text: "What the packet says." },
  { name: "sown", type: "date, or none", text: "" },
  { name: "tags", type: "map of text to list of Tag", text: "Labels by name.", state: "new" },
  { name: "mood", type: "number", text: "", state: "changed" },
  { name: "shelf", type: "the shelf it is on", text: "Where it is kept." },
  { name: "old", type: "number", text: "", state: "removed" },
];
const stub = (language: string, signature: Signature | null, fails?: string, later?: string) =>
  linesText(
    stubLines(
      { bare: "addSeed", kind: "function", signature, fields: [] },
      codeStyle(language, fails ?? null, later ?? null),
    ),
  );

describe("signatures in a language", () => {
  test("TypeScript wraps the result in the failure and later templates", () => {
    expect(stub("typescript", add)).toEqual([
      "declare function addSeed(seed: Seed, tray: string[]): Promise<Result<SeedId | null, Full | Duplicate>>;",
    ]);
  });

  test("Kotlin takes suspend as a modifier and lists the failures it cannot write", () => {
    expect(stub("kotlin", add)).toEqual([
      "// fails with Full, Duplicate",
      "suspend fun addSeed(seed: Seed, tray: List<String>): Result<SeedId?> = TODO()",
    ]);
  });

  test("plain words say the same in a sentence", () => {
    expect(stub("plain", add)).toEqual([
      "addSeed takes seed (Seed) and tray (list of text), gives back id of Seed, or none, can fail with Full or Duplicate, and its result arrives later",
    ]);
    expect(stub("plain", { params: [] })).toEqual(["addSeed takes nothing and gives back nothing"]);
  });

  test("a project's own templates replace the language's", () => {
    expect(stub("typescript", add, "Outcome<T, E>", "Eventually<T>")).toEqual([
      "declare function addSeed(seed: Seed, tray: string[]): Eventually<Outcome<SeedId | null, Full | Duplicate>>;",
    ]);
    expect(stub("typescript", add, "T or an error", "async")).toEqual([
      "// fails with Full, Duplicate",
      "async function addSeed(seed: Seed, tray: string[]): SeedId | null or an error;",
    ]);
  });

  test("a name with no signature stays its plain name", () => {
    expect(stub("typescript", null)).toEqual(["addSeed"]);
    expect(stub("plain", null)).toEqual(["addSeed"]);
  });

  test("a name with no signature shows its name as written, with what it takes, returns, and uses", () => {
    const lines = stubLines(
      {
        bare: "evaluate",
        name: "evaluate(description, grid)",
        kind: "function",
        signature: null,
        fields: [],
        links: {
          takes: [{ link: "src/a.ts:Grid", text: "Grid" }, "Cell"],
          returns: ["RuleCheck"],
          uses: ["ops table"],
        },
      },
      codeStyle("kotlin", null, null),
    );
    expect(linesText(lines)).toEqual(["evaluate(description, grid)"]);
    const note = refsNote({
      bare: "evaluate",
      kind: "function",
      signature: null,
      fields: [],
      links: {
        takes: [{ link: "src/a.ts:Grid", text: "Grid" }, "Cell"],
        returns: ["RuleCheck"],
        uses: ["ops table"],
      },
    });
    expect(note).toContainEqual({ link: "src/a.ts:Grid", text: "Grid" });
    expect(linesText(docLines("Check it.", "", "typescript", note ? [note] : []))).toEqual([
      "/**",
      " * Check it.",
      " * Takes Grid, Cell. Returns RuleCheck. Uses ops table.",
      " */",
    ]);
    expect(linesText(docLines("Check it.", "", "plain", note ? [note] : []))).toEqual([
      "// Check it.",
      "// Takes Grid, Cell. Returns RuleCheck. Uses ops table.",
    ]);
  });

  test("a method name is written as a method", () => {
    const sig: Signature = { params: [{ name: "seed", type: type("Seed") }] };
    const written = (language: string) =>
      linesText(
        stubLines(
          { bare: "Shelf.add", kind: "function", signature: sig, fields: [] },
          codeStyle(language, null, null),
        ),
      );
    expect(written("typescript")).toEqual([
      "declare class Shelf {",
      "  add(seed: Seed): void;",
      "}",
    ]);
    expect(written("kotlin")).toEqual(["fun Shelf.add(seed: Seed) = TODO()"]);
  });

  test("a signature with no result and nothing else is void or Unit", () => {
    expect(stub("typescript", { params: [] })).toEqual(["declare function addSeed(): void;"]);
    expect(stub("kotlin", { params: [] })).toEqual(["fun addSeed() = TODO()"]);
  });
});

test("a class with a signature writes its constructor", () => {
  const shelf: Signature = { params: [{ name: "rows", type: type("number") }] };
  const written = (language: string) =>
    linesText(
      stubLines(
        { bare: "Shelf", kind: "class", signature: shelf, fields: [] },
        codeStyle(language, null, null),
      ),
    );
  expect(written("typescript")).toEqual([
    "declare class Shelf {",
    "  constructor(rows: number);",
    "}",
  ]);
  expect(written("kotlin")).toEqual(["class Shelf(val rows: Double)"]);
});

describe("data structures in a language", () => {
  const data = (language: string) =>
    linesText(
      stubLines(
        { bare: "Packet", kind: "data", signature: null, fields, stored: "table packets" },
        codeStyle(language, null, null),
      ),
    );

  test("TypeScript writes an interface with each field's description as a comment", () => {
    expect(data("typescript")).toEqual([
      "// Stored in table packets",
      "interface Packet {",
      "  /** What the packet says. */",
      "  name: string;",
      "  sown: Date | null;",
      "  /** Labels by name. (new) */",
      "  tags: Map<string, Tag[]>;",
      "  /** (changed) */",
      "  mood: number;",
      "  /** Where it is kept. */",
      "  shelf: unknown /* the shelf it is on */;",
      "  // removed: old",
      "}",
    ]);
  });

  test("Kotlin writes a data class", () => {
    expect(data("kotlin")).toEqual([
      "// Stored in table packets",
      "data class Packet(",
      "  /** What the packet says. */",
      "  val name: String,",
      "  val sown: LocalDate?,",
      "  /** Labels by name. (new) */",
      "  val tags: Map<String, List<Tag>>,",
      "  /** (changed) */",
      "  val mood: Double,",
      "  /** Where it is kept. */",
      "  val shelf: Any /* the shelf it is on */,",
      "  // removed: old",
      ")",
    ]);
  });

  test("plain words list the fields", () => {
    expect(data("plain")).toEqual([
      "// Stored in table packets",
      "Packet holds",
      "  name (text): What the packet says.",
      "  sown (date, or none)",
      "  tags (map of text to list of Tag): Labels by name. (new)",
      "  mood (number) (changed)",
      "  shelf (the shelf it is on): Where it is kept.",
      "  old (number) is taken out",
    ]);
  });
});

test("a type name is a piece that links to its definition, shown by its bare name", () => {
  const lines = stubLines(
    {
      bare: "show",
      kind: "function",
      signature: { params: [{ name: "seed", type: type("src/seeds.ts:Seed") }] },
      fields: [],
    },
    codeStyle("typescript", null, null),
  );
  expect(lines[0]?.pieces).toContainEqual({ link: "src/seeds.ts:Seed", text: "Seed" });
});

describe("the signature a builder is handed", () => {
  test("the plain sentence, then what the session wrote in the project's language", () => {
    expect(signatureBrief("addSeed", add)).toEqual([
      "addSeed takes seed (Seed) and tray (list of text), gives back id of Seed, or none, can fail with Full or Duplicate, and its result arrives later",
    ]);
    expect(signatureBrief("addSeed", { ...add, written: "fun addSeed(): Unit" })).toEqual([
      "addSeed takes seed (Seed) and tray (list of text), gives back id of Seed, or none, can fail with Full or Duplicate, and its result arrives later",
      "As written in the project's language: fun addSeed(): Unit",
    ]);
  });
});

describe("doc comments", () => {
  test("TypeScript and Kotlin write a block, plain words a line each", () => {
    expect(
      linesText(docLines("Put a seed on the shelf.", "Step 2 · L1, L3", "typescript")),
    ).toEqual(["/**", " * Put a seed on the shelf.", " * Step 2 · L1, L3", " */"]);
    expect(linesText(docLines("Put a seed on the shelf.", "Step 2", "plain"))).toEqual([
      "// Put a seed on the shelf.",
      "// Step 2",
    ]);
    expect(docLines("Put.", "Step 1", "kotlin")).toEqual(docLines("Put.", "Step 1", "typescript"));
  });
});

describe("the templates for failure and later values", () => {
  test("the language's own are the default, unknown languages fall back to TypeScript", () => {
    expect(codeStyle(null, null, null)).toEqual({
      language: "typescript",
      fails: "Result<T, E>",
      later: "Promise<T>",
    });
    expect(codeStyle("kotlin", "", "")).toEqual({
      language: "kotlin",
      fails: "Result<T>",
      later: "suspend",
    });
    expect(codeStyle("cobol", null, null).language).toBe("typescript");
  });

  test("a failure template must hold T, a later template may be a modifier", () => {
    expect(templateRefusal("fails", "Result<T, E>")).toBeNull();
    expect(templateRefusal("fails", "throws")).toContain("T");
    expect(templateRefusal("later", "suspend")).toBeNull();
    expect(templateRefusal("later", "Promise<T>")).toBeNull();
    expect(templateRefusal("later", "")).toContain("empty");
  });
});

test("a name is cut only from its parameters on, never at a space", () => {
  expect(bareName("public exports")).toBe("public exports");
  expect(bareName("ops table")).toBe("ops table");
  expect(bareName("evaluate(description, grid)")).toBe("evaluate");
  expect(bareName("row tests (all)")).toBe("row tests");
});

test("a field type with a comment end inside stays inside its comment", () => {
  expect(linesText([{ comment: false, pieces: fieldPieces("a */ b", "typescript") }])).toEqual([
    "unknown /* a * / b */",
  ]);
});
