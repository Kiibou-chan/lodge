import { afterEach, expect, test } from "bun:test";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { LodgeError } from "#app";
import { attempt, GitMissing, resolveRev, run, runBytes } from "#git";
import { isolateGit } from "./isolated.ts";
import { commit, git, removeTemporaryFolders, repository, temporaryFolder } from "./repos.ts";

afterEach(removeTemporaryFolders);

isolateGit();
test("missing_git_is_one_sentence", () => {
  const dir = temporaryFolder();
  expect(() => attempt(["--version"], dir, { PATH: temporaryFolder() })).toThrow(GitMissing);
  expect(() => attempt(["--version"], dir, { PATH: temporaryFolder() })).toThrow(
    "git is not installed or is not on the PATH",
  );
});
test("failure_names_gits_first_line", () => {
  const repo = repository();
  expect(() => runBytes(["rev-parse", "--verify", "nope"], repo)).toThrow(LodgeError);
  expect(() => runBytes(["rev-parse", "--verify", "nope"], repo)).toThrow(
    "fatal: Needed a single revision",
  );
});
test("resolve_rev_gives_null_for_a_missing_ref", () => {
  const repo = repository();
  commit(repo, "README.md", "Made-up project\n", "Start");
  expect(resolveRev(repo, "nope")).toBeNull();
  expect(resolveRev(repo, "main")).toBe(git(repo, "rev-parse", "HEAD"));
});
test("input_reaches_git", () => {
  const repo = repository();
  for (const input of ["a\n", new Uint8Array([97, 10])]) {
    expect(run(["hash-object", "--stdin"], repo, undefined, input)).toBe(
      "78981922613b2afb6025042ff6bd878ac1994e85",
    );
  }
});
test("isolation_reaches_git", () => {
  const repo = repository();
  expect(run(["var", "GIT_AUTHOR_IDENT"], repo)).toStartWith("Test Author <test@example.com>");
  const result = attempt(["config", "--global", "--list"], repo);
  expect(result.code).toBe(0);
  expect(result.stdout).toHaveLength(0);
  expect(git(repo, "var", "GIT_AUTHOR_IDENT")).toStartWith("Test Author <test@example.com>");
  expect(git(repo, "config", "--global", "--list")).toBe("");
});

test("the_servers_own_repository_and_config_variables_never_reach_git", () => {
  const repo = repository();
  commit(repo, "README.md", "Made-up project\n", "Start");
  const other = repository();
  commit(other, "OTHER.md", "Other\n", "Other");
  const planted: Record<string, string> = {
    GIT_DIR: join(other, ".git"),
    GIT_WORK_TREE: other,
    GIT_COMMON_DIR: join(other, ".git"),
    GIT_INDEX_FILE: join(other, ".git", "index"),
    GIT_OBJECT_DIRECTORY: join(other, ".git", "objects"),
    GIT_CONFIG_PARAMETERS: "'core.planted'='yes'",
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "core.counted",
    GIT_CONFIG_VALUE_0: "yes",
  };
  const saved = Object.fromEntries(Object.keys(planted).map((name) => [name, process.env[name]]));
  Object.assign(process.env, planted);
  try {
    expect(run(["rev-parse", "--show-toplevel"], repo)).toBe(realpathSync(repo));
    expect(run(["log", "-1", "--format=%s"], repo)).toBe("Start");
    expect(attempt(["config", "--get", "core.planted"], repo).code).toBe(1);
    expect(attempt(["config", "--get", "core.counted"], repo).code).toBe(1);
    expect(
      run(["config", "--get", "core.given"], repo, { GIT_CONFIG_PARAMETERS: "'core.given'='yes'" }),
    ).toBe("yes");
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
