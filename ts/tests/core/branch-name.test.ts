import { expect, test } from "bun:test";
import { branchNameProblem } from "#core";

// Each name below was checked by hand against git check-ref-format --branch (git 2.56).
test.each([
  "HEAD",
  "a.lock",
  "a/b.lock/c",
  "a/.b",
  ".a",
  "a/",
  "a//b",
  "a.",
  "-a",
  "a@{b",
  "a..b",
  "a b",
  "a~",
  "a:b",
  "a\\b",
  "a?",
  "a*",
  "a[b",
  "a^",
  "",
])("a_name_git_refuses_is_refused %p", (name) => {
  expect(branchNameProblem(name)).not.toBeNull();
});
test.each(["lodge/k-plan00", "feature/x_1.2", "main", "a-b", "ab.lock.x", "A/B"])(
  "a_plain_name_git_accepts_is_accepted %p",
  (name) => {
    expect(branchNameProblem(name)).toBeNull();
  },
);
test("a_name_of_at_most_200_characters_is_accepted_and_a_longer_one_refused", () => {
  expect(branchNameProblem(`lodge/${"a".repeat(194)}`)).toBeNull();
  expect(branchNameProblem(`lodge/${"a".repeat(195)}`)).toBe(
    "branch must be at most 200 characters",
  );
  expect(branchNameProblem("a".repeat(256))).toBe("branch must be at most 200 characters");
});
test.each(["refs/heads/x", "refs/x"])("a_name_starting_with_refs_is_refused %p", (name) => {
  expect(branchNameProblem(name)).toBe(
    "branch must not start with refs/, since lodge adds refs/heads/ itself",
  );
});
test("a_name_merely_starting_with_refs_letters_is_accepted", () => {
  expect(branchNameProblem("refsx/a")).toBeNull();
});
