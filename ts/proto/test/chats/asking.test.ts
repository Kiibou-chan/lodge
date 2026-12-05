import { describe, expect, test } from "bun:test";
import { ROLE } from "../../server/chats/asking.ts";

describe("what a check model is told before each question", () => {
  test("it has no tools and no files", () => {
    expect(ROLE).toContain("no tools");
    expect(ROLE).toContain("cannot read files");
  });

  test("it says what to do where it cannot answer in the form asked", () => {
    expect(ROLE).toContain("cannot answer in that form");
    expect(ROLE).toContain("says what is missing");
  });
});
