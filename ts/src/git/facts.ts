import { exportTargetProblem, type FactAnswer, type GitFacts, LodgeError } from "#app";
import { encodeUtf8 } from "#core";
import { attempt, firstLine, GitMissing, resolveRef, resolveRev, run } from "./run.ts";

type Env = Readonly<Record<string, string>>;

const FULL_HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;
const NAME_BYTES = 255;
const PATH_BYTES = 4096;
const unknown = (reason: string): FactAnswer => ({ outcome: "unknown", reason });
const confirmed = (reason: string): FactAnswer => ({ outcome: "confirmed", reason });

function hashProblem(label: string, hash: string): void {
  if (!FULL_HASH.test(hash)) throw new LodgeError(`${label} named is not a full hash`);
}
// A full ref starts with refs/, so git never reads it as an option; check-ref-format takes no
// --end-of-options and runs outside the repository.
function refProblem(ref: string, shown: string, what: string, env: Env): void {
  const done = attempt(["check-ref-format", ref], "/", env);
  if (done.code === 1) throw new LodgeError(`${shown} is not a name git accepts for ${what}`);
  if (done.code !== 0)
    throw new LodgeError(firstLine(done.stderr) || "git check-ref-format failed");
}
function namesProblem(
  repository: string,
  branches: readonly string[],
  remote: string | null,
  env: Env,
): void {
  if (encodeUtf8(repository).length > PATH_BYTES)
    throw new LodgeError(`a repository path longer than ${PATH_BYTES} bytes is refused`);
  if ([...branches, remote ?? ""].some((name) => encodeUtf8(name).length > NAME_BYTES))
    throw new LodgeError(`a branch or remote name longer than ${NAME_BYTES} bytes is refused`);
  for (const branch of branches) {
    const problem = exportTargetProblem({ repository, branch, remote });
    if (problem !== null) throw new LodgeError(problem.replace(/^export-target: /u, ""));
  }
  for (const branch of branches) refProblem(`refs/heads/${branch}`, branch, "a branch", env);
  if (remote !== null)
    for (const branch of branches)
      refProblem(`refs/remotes/${remote}/${branch}`, `${remote}/${branch}`, "a remote branch", env);
}
function opened(repository: string, env: Env): void {
  run(["rev-parse", "--git-dir"], repository, env);
}
function branchTip(repository: string, branch: string, env: Env): string {
  const sha = resolveRef(repository, `refs/heads/${branch}`, env);
  if (sha === null) throw new LodgeError(`the branch ${branch} is not in this clone`);
  return sha;
}
function commitIn(repository: string, label: string, sha: string, env: Env): string {
  const found = resolveRev(repository, sha, env);
  if (found === null) throw new LodgeError(`${label} ${sha} is not in this clone`);
  if (found !== sha) throw new LodgeError(`${label} ${sha} is not a commit in this clone`);
  return found;
}
function isAncestor(repository: string, older: string, newer: string, env: Env): boolean {
  const done = attempt(
    ["merge-base", "--is-ancestor", "--end-of-options", older, newer],
    repository,
    env,
  );
  if (done.code === 0) return true;
  if (done.code === 1) return false;
  throw new LodgeError(firstLine(done.stderr) || "git merge-base failed");
}
async function answer(body: () => FactAnswer): Promise<FactAnswer> {
  try {
    return body();
  } catch (error) {
    if (error instanceof GitMissing) return unknown("git is not installed");
    if (error instanceof LodgeError) return unknown(error.message);
    throw error;
  }
}

export function gitFactsWith(given: Env): GitFacts {
  const env: Env = { GIT_NO_REPLACE_OBJECTS: "1", GIT_NO_LAZY_FETCH: "1", ...given };
  return {
    commitOn: (repository, sha, branch, base, startTip) =>
      answer(() => {
        hashProblem("the commit", sha);
        if (startTip !== null) hashProblem("the start tip", startTip);
        namesProblem(repository, [branch, base], null, env);
        opened(repository, env);
        const commit = commitIn(repository, "the commit", sha, env);
        const tip = branchTip(repository, branch, env);
        const baseTip = branchTip(repository, base, env);
        const started =
          startTip === null ? null : commitIn(repository, "the start tip", startTip, env);
        if (!isAncestor(repository, commit, tip, env))
          return unknown(`the commit ${sha} is not on ${branch}`);
        if (isAncestor(repository, commit, baseTip, env))
          return unknown(`the commit ${sha} is already on ${base}`);
        if (started !== null && isAncestor(repository, commit, started, env))
          return unknown(`the commit ${sha} was on ${branch} before the run started`);
        return confirmed(`the commit ${sha} is on ${branch}`);
      }),
    tip: async (repository, branch) => {
      namesProblem(repository, [branch], null, env);
      opened(repository, env);
      return resolveRef(repository, `refs/heads/${branch}`, env);
    },
    pushed: (repository, remote, branch, sha) =>
      answer(() => {
        hashProblem("the commit", sha);
        namesProblem(repository, [branch], remote, env);
        opened(repository, env);
        const commit = commitIn(repository, "the commit", sha, env);
        const tracked = resolveRef(repository, `refs/remotes/${remote}/${branch}`, env);
        if (tracked === null)
          return unknown(`the remote ref ${remote}/${branch} is not in this clone`);
        if (!isAncestor(repository, commit, tracked, env))
          return unknown(`${remote}/${branch} does not hold the commit ${sha} in this clone`);
        return confirmed(`${remote}/${branch} holds the commit ${sha}`);
      }),
    merged: (repository, branch, into) =>
      answer(() => {
        namesProblem(repository, [branch, into], null, env);
        if (branch === into) return unknown(`${branch} cannot be merged into itself`);
        opened(repository, env);
        const tip = branchTip(repository, branch, env);
        const target = branchTip(repository, into, env);
        if (!isAncestor(repository, tip, target, env))
          return unknown(`${branch} is not merged into ${into} in this clone`);
        return confirmed(`${branch} is merged into ${into}`);
      }),
  };
}
export const gitFacts: GitFacts = gitFactsWith({});
