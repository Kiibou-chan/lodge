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
