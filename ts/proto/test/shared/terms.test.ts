import { describe, expect, test } from "bun:test";
import { dayOf, marked, termFor, termsOf, usesOf, wordMatches } from "../../shared/terms.ts";
import { listedCall } from "./fixtures.ts";

const DAY_ONE = "2026-12-01T10:00:00.000Z";
const term = (
  id: string,
  word: string,
  means: string,
  more: Record<string, unknown> = {},
  by: "person" | "session" = "session",
  at = DAY_ONE,
) => ({ ...listedCall(id, { tool: "term", word, means, from: [], ...more }, by), at });
const record = (id: string, title: string, text: string, more: Record<string, unknown> = {}) =>
  listedCall(id, { tool: "add", record: `d-${id}`, entry: `s-${id}`, title, text, ...more });

describe("a word in a text", () => {
  test("matches the whole word, in any case, and its plural", () => {
    expect(wordMatches("The Shelf holds shelfs", "shelf")).toEqual([
      [4, 9],
      [16, 22],
    ]);
  });

  test("does not match inside another word, including one joined by a hyphen or underscore", () => {
    expect(wordMatches("The bookshelf and shelving", "shelf")).toEqual([]);
    expect(wordMatches("seed-shelf, shelf-life, shelf_two", "shelf")).toEqual([]);
  });

  test("matches before a full stop, a comma, and an apostrophe", () => {
    expect(wordMatches("A shelf. The shelf's, shelf,", "shelf")).toHaveLength(3);
  });

  test("matches a word of several words and takes regex characters literally", () => {
    expect(wordMatches("A seed shelf. The seed-shelf", "seed shelf")).toEqual([[2, 12]]);
    expect(wordMatches("Use C++ here, not C", "C++")).toEqual([[4, 7]]);
    expect(wordMatches("a (b) c", "(b)")).toEqual([[2, 5]]);
  });
});

describe("the terms of a chat", () => {
  test("a term is settled by the session on the day it was recorded", () => {
    const [first] = termsOf([term("t1", "tray", "A flat box.", { area: "Beds" })]);
    expect(first).toMatchObject({
      id: "t1",
      word: "tray",
      means: "A flat box.",
      area: "Beds",
      from: [],
      settled: { by: "the session", how: "defined", at: DAY_ONE },
      uses: [],
      earlier: [],
    });
  });

  test("a term the person confirms is settled by her on the day she confirmed it", () => {
    const events = [
      term("t1", "tray", "A flat box."),
      { ...listedCall("c1", { tool: "term-confirm", term: "t1" }, "person"), at: "2026-12-03" },
    ];
    expect(termsOf(events)[0]?.settled).toEqual({ by: "you", how: "approved", at: "2026-12-03" });
  });

  test("a term that replaces another is the current one and keeps the earlier meaning", () => {
    const events = [
      term("t1", "tray", "A flat box."),
      term("t2", "Tray", "A flat box with a lid.", { replaces: "t1" }, "person", "2026-12-04"),
    ];
    const current = termsOf(events);
    expect(current.map((each) => each.id)).toEqual(["t2"]);
    expect(current[0]?.settled).toEqual({ by: "you", how: "changed", at: "2026-12-04" });
    expect(current[0]?.earlier).toEqual([
      {
        id: "t1",
        means: "A flat box.",
        settled: { by: "the session", how: "defined", at: DAY_ONE },
      },
    ]);
  });

  test("the earlier meanings of a chain of replacements are listed, newest first", () => {
    const events = [
      term("t1", "tray", "one"),
      term("t2", "tray", "two", { replaces: "t1" }),
      term("t3", "tray", "three", { replaces: "t2" }),
    ];
    expect(termsOf(events)[0]?.earlier.map((each) => each.means)).toEqual(["two", "one"]);
  });

  test("a record uses a term where its title or text has the word", () => {
    const events = [
      term("t1", "tray", "A flat box."),
      record("r1", "Trays are labelled", "Each one gets a name."),
      record("r2", "Beds", "Seedlings start in a tray."),
      record("r3", "Shelf", "Nothing here."),
    ];
    expect(termsOf(events)[0]?.uses).toEqual(["s-r1", "s-r2"]);
  });

  test("a record that was replaced no longer uses a term", () => {
    const events = [
      term("t1", "tray", "A flat box."),
      record("r1", "Trays", "Old text."),
      record("r2", "Beds", "A tray.", { replaces: "d-r1" }),
    ];
    expect(termsOf(events)[0]?.uses).toEqual(["s-r2"]);
  });
});

describe("the entries of a chat as text", () => {
  test("a record with entries gives each entry, and an extended entry is left out", () => {
    const events = [
      record("r1", "Shelf", "old"),
      record("r2", "Shelf and tray", "new", { extends: "d-r1" }),
      listedCall("r3", {
        tool: "add",
        record: "d-r3",
        entry: "",
        title: "Garden",
        entries: [
          { id: "s-a", title: "Bed", text: "Soil." },
          { id: "s-b", title: "Path", text: "Gravel." },
        ],
      }),
    ];
    expect(usesOf(events).map((each) => each.id)).toEqual(["s-r2", "s-a", "s-b"]);
  });
});

describe("marking terms in a text", () => {
  const trays = [{ id: "t1", word: "tray" }];

  test("marks the first use of a term only", () => {
    expect(marked("Fill each tray. Move trays.", trays)).toEqual([
      { text: "Fill each " },
      { text: "tray", term: "t1" },
      { text: ". Move trays." },
    ]);
  });

  test("a text without a term is one segment", () => {
    expect(marked("Nothing here.", trays)).toEqual([{ text: "Nothing here." }]);
  });

  test("the longer word wins where two terms overlap", () => {
    const both = [...trays, { id: "t2", word: "seed tray" }];
    expect(marked("A seed tray.", both)).toEqual([
      { text: "A " },
      { text: "seed tray", term: "t2" },
      { text: "." },
    ]);
  });
});

describe("the terms of a chat, further", () => {
  test("a title and the text beside it do not make one use of a word of two words", () => {
    const events = [
      term("t1", "seed shelf", "A shelf."),
      record("r1", "A seed", "shelf holds trays."),
    ];
    expect(termsOf(events)[0]?.uses).toEqual([]);
  });

  test("a record that was taken back does not use a term", () => {
    const events = [
      term("t1", "tray", "A flat box."),
      record("r1", "Trays", "Text."),
      listedCall("b1", {
        tool: "take-back",
        what: "x",
        plan: "p",
        text: "",
        also: [],
        events: ["r1"],
        branches: [],
        keep: false,
      }),
    ];
    expect(termsOf(events)[0]?.uses).toEqual([]);
  });

  test("a removed term is not there, and its word can be defined again", () => {
    const events = [
      term("t1", "tray", "A flat box."),
      listedCall("x1", { tool: "term-remove", term: "t1" }, "person"),
      term("t2", "tray", "A lidded box."),
    ];
    expect(termsOf(events).map((each) => each.id)).toEqual(["t2"]);
  });

  test("a term keeps its place in the list when its meaning changes", () => {
    const events = [
      term("t1", "tray", "one"),
      term("t2", "shelf", "two"),
      term("t3", "tray", "three", { replaces: "t1" }),
    ];
    expect(termsOf(events).map((each) => each.id)).toEqual(["t3", "t2"]);
  });

  test("the ID of a replaced term resolves to the current term of its chain", () => {
    const events = [
      term("t1", "tray", "one"),
      term("t2", "tray", "two", { replaces: "t1" }),
      term("t3", "tray", "three", { replaces: "t2" }),
    ];
    const terms = termsOf(events);
    expect(termFor(terms, "t1")?.id).toBe("t3");
    expect(termFor(terms, "t3")?.id).toBe("t3");
    expect(termFor(terms, "c-9")).toBeUndefined();
  });
});

describe("the day of a time", () => {
  test("is the day in the reader's own zone", () => {
    expect(dayOf("2026-12-01T23:30:00")).toBe("2026-12-01");
  });
});
