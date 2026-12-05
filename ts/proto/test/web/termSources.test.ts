import { describe, expect, test } from "bun:test";
import { sourcesOf } from "../../web/screens/records/termSources.ts";

const events = [
  {
    id: "c-001",
    at: "t",
    by: "person",
    kind: "message",
    text: "A tray is a flat box for seedlings.",
  },
  {
    id: "c-002",
    at: "t",
    by: "session",
    kind: "message",
    text: "So a tray holds one kind of seed.",
  },
  { id: "c-003", at: "t", by: "session", kind: "call", tool: "heading", title: "Trays" },
  {
    id: "c-005",
    at: "t",
    by: "session",
    kind: "call",
    tool: "add",
    record: "d-7",
    entry: "s-7",
    title: "Trays are labelled",
  },
  { id: "c-006", at: "t", by: "session", kind: "call", tool: "stop" },
] as const;

describe("what a term comes from", () => {
  test("a message of the chat is quoted with who said it", () => {
    expect(sourcesOf(["c-001", "c-002"], events)).toEqual([
      { id: "c-001", said: "You said: “A tray is a flat box for seedlings.”" },
      { id: "c-002", said: "The session said: “So a tray holds one kind of seed.”" },
    ]);
  });

  test("a long message is cut at a word", () => {
    const long = [{ ...events[0], text: `${"seed ".repeat(30)}end` }];
    const [source] = sourcesOf(["c-001"], long);
    expect(source?.said?.endsWith("seed…”")).toBe(true);
    expect(source?.said?.length).toBeLessThan(100);
  });

  test("an entry that added a record is that record, linked under its title", () => {
    expect(sourcesOf(["c-005"], events)).toEqual([
      { id: "c-005", record: { id: "d-7", title: "Trays are labelled" } },
    ]);
  });

  test("another entry of the chat is named by what the chat calls it", () => {
    expect(sourcesOf(["c-003", "c-006"], events)).toEqual([
      { id: "c-003", name: "Trays" },
      { id: "c-006", name: "An entry of the chat" },
    ]);
  });

  test("a record is left to be shown by its own link", () => {
    expect(sourcesOf(["d-1"], events)).toEqual([{ id: "d-1" }]);
  });
});
