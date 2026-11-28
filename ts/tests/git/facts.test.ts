import { afterEach, expect, test } from "bun:test";
import { gitFactsWith } from "#git";
import { isolateGit } from "./isolated.ts";
import {
  bareRemote,
  clone,
  commit,
  git,
  removeTemporaryFolders,
  repository,
  seeded,
} from "./repos.ts";

afterEach(removeTemporaryFolders);

const SCRUBBED = { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const facts = gitFactsWith(SCRUBBED);
const NO_REPOSITORY = "/nonexistent/lodge-facts-test";
const SHA = "a".repeat(40);
const unknown = (reason: string) => ({ outcome: "unknown" as const, reason });

isolateGit();
// Ancestry in a real history is what these answer, so they need a temporary repository.
function project(): { repo: string; main: string } {
  const repo = repository();
  commit(repo, "README.md", "A made-up project\n", "Start");
  return { repo, main: git(repo, "rev-parse", "HEAD") };
}

test("a_commit_only_on_main_is_not_on_the_task_branch", async () => {
  const { repo } = project();
  git(repo, "branch", "lodge/p-1");
  commit(repo, "main.md", "On main\n", "Main only");
  const sha = git(repo, "rev-parse", "HEAD");
  expect(await facts.commitOn(repo, sha, "lodge/p-1", "main", null)).toEqual(
    unknown(`the commit ${sha} is not on lodge/p-1`),
  );
});

test("commit_on_confirms_only_a_commit_after_the_base_and_the_start_tip", async () => {
  const { repo, main } = project();
  git(repo, "checkout", "-b", "lodge/p-1");
  commit(repo, "sibling.md", "Earlier\n", "Sibling");
  const sibling = git(repo, "rev-parse", "HEAD");
  const startTip = await facts.tip(repo, "lodge/p-1");
  expect(startTip).toBe(sibling);
  commit(repo, "mine.md", "Mine\n", "Mine");
  const mine = git(repo, "rev-parse", "HEAD");
  expect(await facts.commitOn(repo, mine, "lodge/p-1", "main", startTip)).toEqual({
    outcome: "confirmed",
    reason: `the commit ${mine} is on lodge/p-1`,
  });
  expect(await facts.commitOn(repo, mine, "lodge/p-1", "main", null)).toMatchObject({
    outcome: "confirmed",
  });
  expect(await facts.commitOn(repo, sibling, "lodge/p-1", "main", startTip)).toEqual(
    unknown(`the commit ${sibling} was on lodge/p-1 before the run started`),
  );
  expect(await facts.commitOn(repo, main, "lodge/p-1", "main", null)).toEqual(
    unknown(`the commit ${main} is already on main`),
  );
  expect(await facts.commitOn(repo, SHA, "lodge/p-1", "main", null)).toEqual(
    unknown(`the commit ${SHA} is not in this clone`),
  );
  expect(await facts.commitOn(repo, mine, "lodge/p-2", "main", null)).toEqual(
    unknown("the branch lodge/p-2 is not in this clone"),
  );
  expect(await facts.tip(repo, "lodge/p-2")).toBeNull();
});

test("pushed_reads_only_the_remote_ref", async () => {
  const remote = bareRemote();
  seeded(remote);
  const repo = clone(remote);
  git(repo, "checkout", "-b", "lodge/p-1");
  commit(repo, "mine.md", "Mine\n", "Mine");
  const sha = git(repo, "rev-parse", "HEAD");
  expect(await facts.pushed(repo, "origin", "lodge/p-1", sha)).toEqual(
    unknown("the remote ref origin/lodge/p-1 is not in this clone"),
  );
  git(repo, "push", "origin", "HEAD~1:refs/heads/lodge/p-1");
  git(repo, "fetch", "origin");
  expect(await facts.pushed(repo, "origin", "lodge/p-1", sha)).toEqual(
    unknown(`origin/lodge/p-1 does not hold the commit ${sha} in this clone`),
  );
  git(repo, "push", "origin", "lodge/p-1");
  expect(await facts.pushed(repo, "origin", "lodge/p-1", sha)).toEqual({
    outcome: "confirmed",
    reason: `origin/lodge/p-1 holds the commit ${sha}`,
  });
});

test("merged_is_confirmed_once_the_branch_tip_is_in_its_target", async () => {
  const { repo } = project();
  git(repo, "checkout", "-b", "lodge/p-1");
  commit(repo, "mine.md", "Mine\n", "Mine");
  git(repo, "checkout", "main");
  expect(await facts.merged(repo, "lodge/p-1", "lodge/p-1")).toEqual(
    unknown("lodge/p-1 cannot be merged into itself"),
  );
  expect(await facts.merged(repo, "lodge/p-1", "main")).toEqual(
    unknown("lodge/p-1 is not merged into main in this clone"),
  );
  git(repo, "merge", "--no-ff", "-m", "Merge", "lodge/p-1");
  expect(await facts.merged(repo, "lodge/p-1", "main")).toEqual({
    outcome: "confirmed",
    reason: "lodge/p-1 is merged into main",
  });
});

test("a_name_git_would_misread_is_refused_before_git_reads_the_repository", async () => {
  const refusals: [Promise<unknown>, string][] = [
    [facts.commitOn("relative/repo", SHA, "b", "main", null), "repository"],
    [facts.commitOn(NO_REPOSITORY, SHA, "-b", "main", null), "branch"],
    [facts.commitOn(NO_REPOSITORY, SHA, "b", "--output=x", null), "branch"],
    [facts.commitOn(NO_REPOSITORY, SHA, "b..c", "main", null), "branch"],
    [facts.commitOn(NO_REPOSITORY, SHA, "b.lock", "main", null), "ending in .lock"],
    [facts.commitOn(NO_REPOSITORY, SHA, "b", "main", "HEAD"), "full hash"],
    [facts.commitOn(NO_REPOSITORY, "--all", "b", "main", null), "full hash"],
    [facts.pushed(NO_REPOSITORY, "-o", "b", SHA), "remote"],
    [facts.pushed(NO_REPOSITORY, "o/.x", "b", SHA), "o/.x"],
    [facts.pushed(NO_REPOSITORY, "o\n", "b", SHA), "control"],
    [facts.merged(NO_REPOSITORY, "b", "-into"), "branch"],
    [facts.commitOn(NO_REPOSITORY, "\u001b[31m", "b", "main", null), "full hash"],
    [facts.commitOn(NO_REPOSITORY, SHA, "b", "main", "x".repeat(200000)), "full hash"],
    [facts.commitOn(NO_REPOSITORY, SHA, "a".repeat(200000), "main", null), "255 bytes"],
    [facts.pushed(NO_REPOSITORY, "o".repeat(256), "b", SHA), "255 bytes"],
    [facts.merged(`/${"r".repeat(5000)}`, "b", "main"), "4096 bytes"],
  ];
  for (const [answer, word] of refusals) {
    const got = (await answer) as { outcome: string; reason: string };
    expect(got.outcome).toBe("unknown");
    expect(got.reason).toContain(word);
    expect(got.reason).not.toContain("cannot change to");
    expect(got.reason).not.toMatch(/\p{Cc}|--all|HEAD|xxx|aaa|ooo|rrr/u);
  }
  await expect(facts.tip(NO_REPOSITORY, "-b")).rejects.toThrow("branch");
});

test("a_path_that_is_no_repository_answers_gits_first_line", async () => {
  expect(await facts.merged(NO_REPOSITORY, "b", "main")).toEqual(
    unknown(`fatal: cannot change to '${NO_REPOSITORY}': No such file or directory`),
  );
});

test("missing_git_answers_unknown", async () => {
  const none = gitFactsWith({ ...SCRUBBED, PATH: NO_REPOSITORY });
  expect(await none.pushed(NO_REPOSITORY, "origin", "b", SHA)).toEqual(
    unknown("git is not installed"),
  );
  await expect(none.tip(NO_REPOSITORY, "b")).rejects.toThrow("git is not installed");
});
