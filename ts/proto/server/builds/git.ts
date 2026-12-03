// git in a project's folder, for what builders build: each part on a branch of its own in a working
// copy under the cache folder, a commit per step, and a merge into the folder's branch once a part
// is built. Every command runs in the project's folder or in one of its working copies, with a
// fixed identity and without the machine's git settings; nothing is pushed and no remote is read.
import { realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Merged } from "../../shared/planCalls.ts";

const COPIES = join(
  process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"),
  "lodge-prototype",
  "worktrees",
);
const SETTINGS = [
  "-c",
  "user.name=lodge",
  "-c",
  "user.email=lodge@lodge.invalid",
  "-c",
  "commit.gpgsign=false",
  "-c",
  "core.hooksPath=/dev/null",
];
const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_TERMINAL_PROMPT: "0",
  GIT_EDITOR: "true",
};
const SLUG_LENGTH = 40;

interface Ran {
  readonly code: number;
  readonly out: string;
  readonly err: string;
}
async function run(cwd: string, args: readonly string[]): Promise<Ran> {
  const process = Bun.spawn(["git", ...SETTINGS, ...args], {
    cwd,
    env: ENV,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
    process.exited,
  ]);
  return { code, out: out.trim(), err: err.trim() };
}
// A command that has to work; its error carries git's own message.
async function git(cwd: string, ...args: string[]): Promise<string> {
  const ran = await run(cwd, args);
  if (ran.code !== 0) throw new Error(`git ${args[0]} did not work: ${ran.err || ran.out}`);
  return ran.out;
}

// What changes a folder's repository runs one after the other, so that two parts that start at
// once do not make it twice.
const queues = new Map<string, Promise<unknown>>();
function serial<T>(folder: string, task: () => Promise<T>): Promise<T> {
  const done = (queues.get(folder) ?? Promise.resolve()).then(task, task);
  queues.set(
    folder,
    done.catch(() => undefined),
  );
  return done;
}

const branchName = (part: string, name: string) =>
  `lodge/${part}-${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .slice(0, SLUG_LENGTH)
    .replace(/^-|-$/gu, "")}`;

// Makes the folder a git repository of its own where it is none, with a first commit of what it
// holds. A folder inside another repository is refused, since lodge acts on the folder alone.
async function ownRepository(folder: string) {
  const top = await run(folder, ["rev-parse", "--show-toplevel"]);
  if (top.code !== 0) await git(folder, "init", "-b", "main");
  else if ((await realpath(top.out)) !== (await realpath(folder)))
    throw new Error(
      "The project's folder is inside another git repository. Choose a folder of its own in Settings.",
    );
  if ((await run(folder, ["rev-parse", "--verify", "HEAD"])).code === 0) return;
  await git(folder, "add", "-A");
  await git(
    folder,
    "commit",
    "--allow-empty",
    "-m",
    "What the folder held before lodge built in it",
  );
}

// Where the working copy of a part is made.
export const copyPath = (project: string, part: string) => join(COPIES, project, part);

// The working copy that has a branch checked out, from git's own list.
async function copyOf(folder: string, branch: string): Promise<string | null> {
  const listed = await git(folder, "worktree", "list", "--porcelain");
  for (const block of listed.split("\n\n")) {
    const path = /^worktree (.+)$/mu.exec(block)?.[1];
    if (path && block.includes(`\nbranch refs/heads/${branch}`)) return path;
  }
  return null;
}
const hasBranch = async (folder: string, branch: string) =>
  (await run(folder, ["rev-parse", "--verify", `refs/heads/${branch}`])).code === 0;

// The working copy a part is built in, made on first use from the folder's branch. Before each
// step the folder's branch is merged in, so that a step builds on parts merged since; where that
// merge has a conflict it is aborted and the step does not start.
export const workingCopy = (folder: string, project: string, part: string, name: string) =>
  serial(folder, () => copyFor(folder, project, part, name));
async function copyFor(folder: string, project: string, part: string, name: string) {
  await ownRepository(folder);
  const branch = (await copyBranch(folder, part)) ?? branchName(part, name);
  let path = await copyOf(folder, branch);
  if (path === null) {
    path = copyPath(project, part);
    await git(folder, "worktree", "prune");
    if (await hasBranch(folder, branch)) await git(folder, "worktree", "add", path, branch);
    else await git(folder, "worktree", "add", "-b", branch, path, "HEAD");
  }
  const head = await git(folder, "rev-parse", "HEAD");
  if ((await run(path, ["merge-base", "--is-ancestor", head, "HEAD"])).code !== 0) {
    const merged = await run(path, ["merge", "--no-edit", head]);
    if (merged.code !== 0) {
      await run(path, ["merge", "--abort"]);
      throw new Error(
        `The folder's branch does not merge into the branch of this part: ${merged.out || merged.err}`,
      );
    }
  }
  return { path, branch };
}
// The branch of a part that exists already, whatever the part was called when it was made.
async function copyBranch(folder: string, part: string): Promise<string | null> {
  const listed = await git(
    folder,
    "for-each-ref",
    "--format=%(refname:short)",
    "refs/heads/lodge/",
  );
  return listed.split("\n").find((branch) => branch.startsWith(`lodge/${part}-`)) ?? null;
}

// Commits everything in a working copy; null where nothing changed.
export async function commitAll(path: string, message: string): Promise<string | null> {
  await git(path, "add", "-A");
  if ((await run(path, ["diff", "--cached", "--quiet"])).code === 0) return null;
  await git(path, "commit", "-m", message);
  return git(path, "rev-parse", "HEAD");
}

// Sets a part's branch back to an earlier commit. Where it is kept, what was there, unfinished
// work included, stays reachable under `keep`. Answers with the commit it was set back from.
export const setBack = (folder: string, branch: string, to: string, keep: string | null) =>
  serial(folder, () => setBackNow(folder, branch, to, keep));
async function setBackNow(folder: string, branch: string, to: string, keep: string | null) {
  const path = await copyOf(folder, branch);
  if (path !== null && keep !== null)
    await commitAll(path, "Unfinished work, kept when taken back");
  const from = await git(folder, "rev-parse", `refs/heads/${branch}`);
  if (keep !== null) await git(folder, "update-ref", keep, from);
  if (path === null) await git(folder, "branch", "-f", branch, to);
  else {
    await git(path, "reset", "--hard", to);
    await git(path, "clean", "-fd");
  }
  return from;
}

// Puts a kept run's commits back on its branch, where nothing was committed there since it was
// set back. Answers why not, or null.
export const bringBack = (folder: string, branch: string, to: string, ref: string) =>
  serial(folder, () => bringBackNow(folder, branch, to, ref));
async function bringBackNow(folder: string, branch: string, to: string, ref: string) {
  const now = await git(folder, "rev-parse", `refs/heads/${branch}`);
  if (now !== to) return "Something was built on this part since. Take that back first.";
  const path = await copyOf(folder, branch);
  if (path === null) await git(folder, "branch", "-f", branch, ref);
  else await git(path, "reset", "--hard", ref);
  await git(folder, "update-ref", "-d", ref);
  return null;
}
export const dropKept = (folder: string, ref: string) => git(folder, "update-ref", "-d", ref);

// The commit before a commit.
export const parentOf = (folder: string, commit: string) => git(folder, "rev-parse", `${commit}^`);

// Whether the folder's branch has a part's branch merged already.
export async function hasMerged(folder: string, branch: string) {
  return (await run(folder, ["merge-base", "--is-ancestor", branch, "HEAD"])).code === 0;
}

// Merges a part's branch into the folder's branch, as a plain merge. Where git reports a conflict
// the merge is aborted, and the files are named.
export const mergeBranch = (folder: string, branch: string, message: string) =>
  serial(folder, () => mergeNow(folder, branch, message));
async function mergeNow(folder: string, branch: string, message: string) {
  const merged = await run(folder, ["merge", "--no-edit", "-m", message, branch]);
  if (merged.code === 0)
    return {
      outcome: "merged" as Merged,
      text: merged.out,
      files: [] as string[],
      commit: await git(folder, "rev-parse", "HEAD"),
    };
  const conflicted = await run(folder, ["diff", "--name-only", "--diff-filter=U"]);
  const files = conflicted.out === "" ? [] : conflicted.out.split("\n");
  if (files.length > 0) await run(folder, ["merge", "--abort"]);
  return {
    outcome: (files.length > 0 ? "conflict" : "refused") as Merged,
    text: merged.err || merged.out,
    files,
  };
}

// The files a commit changed, each with how, and its unified diff.
export async function changesOf(folder: string, commit: string) {
  const listed = await git(folder, "show", "--format=", "--name-status", commit);
  const files = listed
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [status = "", ...paths] = line.split("\t");
      return { status: status.charAt(0), path: paths.at(-1) ?? "" };
    });
  return { files, diff: await git(folder, "show", "--format=", "--no-color", commit) };
}

// Starts the merge of the folder's branch into a part's working copy and leaves what conflicts
// there for the merging agent. Answers with the files in conflict, empty where git merged it all
// and committed; null where the merge did not start.
export const mergeIntoCopy = (folder: string, path: string) =>
  serial(folder, async () => {
    const head = await git(folder, "rev-parse", "HEAD");
    const merged = await run(path, ["merge", "--no-edit", head]);
    if (merged.code === 0) return { head, files: [] as string[] };
    const conflicted = await run(path, ["diff", "--name-only", "--diff-filter=U"]);
    if (conflicted.out === "") return null;
    return { head, files: conflicted.out.split("\n") };
  });
// Ends a merge the merging agent worked on: committed with every file as it left it, or aborted.
export async function endCopyMerge(path: string, keep: boolean) {
  if (!keep) return void (await run(path, ["merge", "--abort"]));
  await git(path, "add", "-A");
  await git(path, "commit", "-m", "Merge the folder's branch, with the merging agent's resolution");
}

// The unified diff from one commit to another, of the files named; null where git cannot read
// either commit, as after a discarded run's commits were removed.
export async function diffBetween(
  folder: string,
  from: string,
  to: string,
  files: readonly string[],
): Promise<string | null> {
  const ran = await run(folder, ["diff", "--no-color", from, to, "--", ...files]);
  return ran.code === 0 ? ran.out : null;
}
