import { afterEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { gitFactsWith } from "#git";
import { isolateGit } from "./isolated.ts";
import {
  bareRemote,
  commit,
  git,
  removeTemporaryFolders,
  repository,
  seeded,
  temporaryFolder,
} from "./repos.ts";

afterEach(removeTemporaryFolders);

const facts = gitFactsWith({ GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" });
const unknown = (reason: string) => ({ outcome: "unknown" as const, reason });

isolateGit();
// Refs, objects, and remotes planted in a real repository are what these answer on, so they need one.
function project(): { repo: string; main: string } {
  const repo = repository();
  commit(repo, "README.md", "A made-up project\n", "Start");
  return { repo, main: git(repo, "rev-parse", "HEAD") };
}

test("a_tag_or_branch_named_like_an_absent_ref_answers_for_nothing", async () => {
  const { repo, main } = project();
  git(repo, "tag", "refs/remotes/origin/lodge/p-1", main);
  git(repo, "branch", "refs/heads/lodge/p-2", main);
  git(repo, "tag", "refs/heads/lodge/p-3", main);
  git(repo, "branch", "lodge/p-4/x\u2028refs/heads/lodge/p-4", main);
  expect(await facts.pushed(repo, "origin", "lodge/p-1", main)).toEqual(
    unknown("the remote ref origin/lodge/p-1 is not in this clone"),
  );
  expect(await facts.commitOn(repo, main, "lodge/p-2", "main", null)).toEqual(
    unknown("the branch lodge/p-2 is not in this clone"),
  );
  expect(await facts.merged(repo, "main", "lodge/p-3")).toEqual(
    unknown("the branch lodge/p-3 is not in this clone"),
  );
  expect(await facts.tip(repo, "lodge/p-2")).toBeNull();
  expect(await facts.tip(repo, "lodge/p-4")).toBeNull();
});

test("a_hash_the_partial_clone_lacks_fetches_nothing", async () => {
  const remote = bareRemote();
  git(remote, "config", "uploadpack.allowFilter", "true");
  const mine = seeded(remote);
  const repo = temporaryFolder();
  git(repo, "clone", "--filter=tree:0", `file://${remote}`, ".");
  const marker = join(temporaryFolder(), "fetched");
  git(repo, "config", "remote.origin.uploadpack", `touch ${marker}; git-upload-pack`);
  commit(mine, "later.md", "Later\n", "Later");
  git(mine, "push", "origin", "main");
  const later = git(mine, "rev-parse", "HEAD");
  expect(await facts.commitOn(repo, later, "main", "main", null)).toEqual(
    unknown(`the commit ${later} is not in this clone`),
  );
  expect(existsSync(marker)).toBe(false);
});

test("a_name_that_resolves_to_another_object_is_not_that_commit", async () => {
  const { repo, main } = project();
  git(repo, "checkout", "-b", "side");
  commit(repo, "side.md", "Side\n", "Side");
  const long = "f".repeat(64);
  git(repo, "branch", long);
  git(repo, "tag", "-a", "-m", "Tag", "marked");
  const tag = git(repo, "rev-parse", "marked");
  expect(await facts.commitOn(repo, long, "side", "main", null)).toEqual(
    unknown(`the commit ${long} is not a commit in this clone`),
  );
  expect(await facts.commitOn(repo, tag, "side", "main", null)).toEqual(
    unknown(`the commit ${tag} is not a commit in this clone`),
  );
  expect(tag).not.toBe(main);
});

test("a_replace_ref_does_not_change_the_history_answered", async () => {
  const { repo } = project();
  git(repo, "checkout", "-b", "lodge/p-1");
  commit(repo, "mine.md", "Mine\n", "Mine");
  git(repo, "replace", "--graft", "HEAD");
  expect(await facts.merged(repo, "main", "lodge/p-1")).toEqual({
    outcome: "confirmed",
    reason: "main is merged into lodge/p-1",
  });
});
