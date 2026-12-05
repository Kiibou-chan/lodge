import { describe, expect, test } from "bun:test";
import { fileActivity } from "../../server/builds/runner.ts";

describe("builder file activity", () => {
  test("keeps the full path of a write outside the worktree", () => {
    expect(fileActivity("/seed-shelf", "Write", { file_path: "/neighbour/notes.txt" }).path).toBe(
      "/neighbour/notes.txt",
    );
    expect(fileActivity("/seed-shelf", "Edit", { file_path: "../neighbour/notes.txt" }).path).toBe(
      "/neighbour/notes.txt",
    );
  });
});
