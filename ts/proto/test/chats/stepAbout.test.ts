import { expect, test } from "bun:test";
import { stepAbout } from "../../shared/stepAbout.ts";

test("names what a call is about: a record, a part, a file, a query, or a title", () => {
  expect(stepAbout({ tool: "show", ref: "d-seed01" })).toEqual(["d-seed01"]);
  expect(stepAbout({ tool: "contract", of: "c-001", lines: [] })).toEqual(["c-001"]);
  expect(stepAbout({ tool: "part-edit", part: "c-002", name: "Garden plan" })).toEqual(["c-002"]);
  expect(stepAbout({ tool: "file-read", path: "src/shelf.ts" })).toEqual(["src/shelf.ts"]);
  expect(stepAbout({ tool: "search", query: "sowing month" })).toEqual(["sowing month"]);
  expect(stepAbout({ tool: "add", title: "Packets carry a sowing month" })).toEqual([
    "Packets carry a sowing month",
  ]);
  expect(stepAbout({ tool: "part", name: "Seed shelf" })).toEqual(["Seed shelf"]);
  expect(stepAbout({ tool: "open-point", text: "Which months?" })).toEqual(["Which months?"]);
  expect(stepAbout({ tool: "parts-withdraw", parts: ["c-001", "c-002"] })).toEqual([
    "c-001",
    "c-002",
  ]);
});

test("names nothing where a call is about the whole chat", () => {
  expect(stepAbout({ tool: "chat-read" })).toEqual([]);
  expect(stepAbout({ tool: "say", text: "A reply to the author" })).toEqual([]);
});
