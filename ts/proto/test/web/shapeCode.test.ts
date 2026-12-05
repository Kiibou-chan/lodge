import { describe, expect, test } from "bun:test";
import type { ScopeValue } from "../../web/api/settings.ts";
import { pathOfAnchor } from "../../web/screens/shape/code/anchors.ts";
import { styleOfSettings } from "../../web/screens/shape/code/style.ts";
import { closeTab, openTab } from "../../web/screens/shape/code/tabs.ts";
import { startsOf, stepTag } from "../../web/screens/shape/code/tags.ts";
import { fileTree } from "../../web/screens/shape/code/tree.ts";

describe("the style a project's settings give", () => {
  const value = (own: string | null, above: string | null): ScopeValue =>
    ({
      own,
      above: { value: above, from: { kind: above === null ? "default" : "all" } },
    }) as ScopeValue;

  test("the project's own value wins over the one above, and the language fills the rest", () => {
    expect(styleOfSettings({})).toEqual({
      language: "typescript",
      fails: "Result<T, E>",
      later: "Promise<T>",
    });
    expect(
      styleOfSettings({
        "code.language": value(null, "kotlin"),
        "code.later": value("Deferred<T>", "suspend"),
      }),
    ).toEqual({ language: "kotlin", fails: "Result<T>", later: "Deferred<T>" });
    expect(styleOfSettings({ "code.language": value("plain", "kotlin") }).language).toBe("plain");
  });

  test("a template set at a level above the language's is not carried into it", () => {
    expect(
      styleOfSettings({
        "code.language": value("typescript", "kotlin"),
        "code.fails": value(null, "Either<E, T>"),
      }),
    ).toEqual({ language: "typescript", fails: "Result<T, E>", later: "Promise<T>" });
    expect(
      styleOfSettings({
        "code.language": value(null, "kotlin"),
        "code.fails": value("Either<E, T>", null),
      }).fails,
    ).toBe("Either<E, T>");
  });
});

describe("the file tree", () => {
  test("folders come first, each sorted, with files under the folder they are in", () => {
    const tree = fileTree([
      { path: "src/shelf/seed.ts", state: "new" },
      { path: "README.md", state: "changed" },
      { path: "src/main.ts", state: "changed" },
      { path: "src/shelf/label.ts", state: "new" },
      { path: "tests/shelf.test.ts", state: "new" },
    ]);
    expect(tree.map((node) => node.name)).toEqual(["src", "tests", "README.md"]);
    const src = tree[0];
    if (src?.kind !== "folder") throw new Error("src is a folder");
    expect(src.children.map((node) => node.name)).toEqual(["shelf", "main.ts"]);
    const shelf = src.children[0];
    if (shelf?.kind !== "folder") throw new Error("shelf is a folder");
    expect(shelf.path).toBe("src/shelf");
    expect(shelf.children.map((node) => [node.name, node.path])).toEqual([
      ["label.ts", "src/shelf/label.ts"],
      ["seed.ts", "src/shelf/seed.ts"],
    ]);
  });

  test("a folder is new where every file in it is new, else changed", () => {
    const [folder] = fileTree([
      { path: "src/a.ts", state: "new" },
      { path: "src/b.ts", state: "changed" },
    ]);
    expect(folder).toMatchObject({ kind: "folder", state: "changed" });
    const [all] = fileTree([
      { path: "src/a.ts", state: "new" },
      { path: "src/b.ts", state: "new" },
    ]);
    expect(all).toMatchObject({ state: "new" });
  });
});

describe("opened files", () => {
  test("opening a file adds a tab once and makes it the one shown", () => {
    const first = openTab({ tabs: [], active: null }, "src/a.ts");
    expect(first).toEqual({ tabs: ["src/a.ts"], active: "src/a.ts" });
    const second = openTab(first, "src/b.ts");
    expect(openTab(second, "src/a.ts")).toEqual({
      tabs: ["src/a.ts", "src/b.ts"],
      active: "src/a.ts",
    });
  });

  test("closing the shown tab shows the one beside it, closing the last shows none", () => {
    const state = { tabs: ["src/a.ts", "src/b.ts", "src/c.ts"], active: "src/b.ts" };
    expect(closeTab(state, "src/b.ts")).toEqual({
      tabs: ["src/a.ts", "src/c.ts"],
      active: "src/c.ts",
    });
    expect(closeTab(state, "src/c.ts")).toEqual({
      tabs: ["src/a.ts", "src/b.ts"],
      active: "src/b.ts",
    });
    expect(closeTab({ tabs: ["src/a.ts"], active: "src/a.ts" }, "src/a.ts")).toEqual({
      tabs: [],
      active: null,
    });
    expect(closeTab({ tabs: ["src/a.ts", "src/b.ts"], active: "src/b.ts" }, "src/a.ts")).toEqual({
      tabs: ["src/b.ts"],
      active: "src/b.ts",
    });
  });
});

describe("the address of a file", () => {
  test("a link to a file of a plan's shape gives the file's path", () => {
    expect(pathOfAnchor("p1", "#shape-p1-file-src/shelf.ts")).toBe("src/shelf.ts");
    expect(pathOfAnchor("p1", "shape-p1-file-src/shelf.ts")).toBe("src/shelf.ts");
    expect(pathOfAnchor("p1", "#shape-p2-file-src/shelf.ts")).toBeNull();
    expect(pathOfAnchor("p1", "#plan-check")).toBeNull();
    expect(pathOfAnchor("p1", "")).toBeNull();
  });
});

describe("what stands in a doc comment", () => {
  test("the step and the lines of the contract it serves", () => {
    expect(stepTag(2, [7, 8])).toBe("Step 2, lines 7 and 8 of the contract");
    expect(stepTag(2, [1, 4, 7])).toBe("Step 2, lines 1, 4, and 7 of the contract");
    expect(stepTag(2, [7])).toBe("Step 2, line 7 of the contract");
    expect(stepTag(1, [])).toBe("Step 1");
    expect(stepTag(null, [3])).toBe("");
  });
});

describe("where the code starts", () => {
  test("each entry names how it starts and the names it calls first", () => {
    const keys = new Map([["listSeeds", "src/shelf.ts:listSeeds"]]);
    const resolve = (ref: string) => keys.get(ref) ?? null;
    expect(
      startsOf(
        [
          { name: "GET /seeds", how: "endpoint", uses: ["listSeeds", "gone"] },
          { name: "tidy", how: "command", uses: [] },
        ],
        resolve,
      ),
    ).toEqual([
      { name: "GET /seeds", how: "endpoint", targets: ["src/shelf.ts:listSeeds"] },
      { name: "tidy", how: "command", targets: [] },
    ]);
  });
});
