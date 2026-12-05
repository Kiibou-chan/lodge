import { mkdir, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { join, relative, resolve } from "node:path";
import { requirePermission, sandboxOn, trustedRepository } from "./approved.ts";
import { canWrite, isOutside } from "./files.ts";
import { sandbox } from "./sandbox.ts";

export const WORKTREES = resolve(
  process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"),
  "lodge-prototype",
  "worktrees",
);

const GIT = [
  "/usr/bin/git",
  "--no-pager",
  "-c",
  "user.name=lodge",
  "-c",
  "user.email=lodge@lodge.invalid",
  "-c",
  "commit.gpgsign=false",
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "core.fsmonitor=false",
];
const ENV = {
  PATH: "/usr/bin:/bin",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_TERMINAL_PROMPT: "0",
  GIT_EDITOR: "true",
  GIT_ALLOW_PROTOCOL: "",
};

async function execute(cwd: string, argv: readonly string[], env = ENV) {
  const process = Bun.spawn([...argv], {
    cwd,
    env,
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

const TRUST_ERROR =
  "Lodge cannot use this Git repository until it is trusted. Answer the trust question on the build page, then try again.";

// rev-parse and the worktree inventory read metadata without running Git helpers.
function plumbing(args: readonly string[]) {
  return args[0] === "rev-parse" || (args[0] === "worktree" && args[1] === "list");
}

interface GitOptions {
  readonly trust: (root: string) => boolean;
  readonly worktrees: string;
  readonly isolate: (root: string) => boolean;
  readonly execute?: typeof execute;
  readonly roots?: Map<string, string>;
}

export function gitRunner(options: GitOptions) {
  const start = options.execute ?? execute;
  const roots = options.roots ?? new Map<string, string>();
  return async (cwd: string, args: readonly string[], newCopy?: string) => {
    const folder = await realpath(cwd);
    const root = roots.get(folder) ?? folder;
    if (!options.trust(root)) throw new Error(TRUST_ERROR);
    const command = [...GIT, ...args];
    if (!options.isolate(root) && newCopy === undefined && root === folder)
      return start(folder, command);

    const probe = await start(folder, [
      ...GIT,
      "rev-parse",
      "--path-format=absolute",
      "--git-common-dir",
    ]);
    const common = probe.code === 0 ? await realpath(probe.out) : null;
    if (root !== folder) {
      const origin = await start(root, [
        ...GIT,
        "rev-parse",
        "--path-format=absolute",
        "--git-common-dir",
      ]);
      if (common === null || origin.code !== 0 || (await realpath(origin.out)) !== common)
        throw new Error(TRUST_ERROR);
    }
    const metadata = await start(folder, [
      ...GIT,
      "rev-parse",
      "--path-format=absolute",
      "--git-dir",
    ]);
    const gitDir = metadata.code === 0 ? await realpath(metadata.out) : common;
    if (
      gitDir !== common &&
      (common === null || gitDir === null || isOutside(relative(common, gitDir)))
    )
      throw new Error(TRUST_ERROR);
    if (plumbing(args)) return start(folder, command);

    const mounts = [{ from: folder, to: folder, writable: newCopy === undefined }];
    if (common !== null && (newCopy !== undefined || isOutside(relative(folder, common))))
      mounts.push({ from: common, to: common, writable: true });
    if (newCopy !== undefined) {
      await mkdir(options.worktrees, { recursive: true });
      if (!canWrite(options.worktrees, newCopy))
        throw new Error(
          "Lodge could not open a working copy safely. Choose another project folder in Settings.",
        );
      await mkdir(newCopy, { recursive: true });
      const copy = await realpath(newCopy);
      if (copy !== newCopy)
        throw new Error(
          "Lodge could not open a working copy safely. Choose another project folder in Settings.",
        );
      roots.set(copy, root);
      mounts.push({ from: copy, to: copy, writable: true });
    }
    return start(folder, options.isolate(root) ? sandbox(folder, command, mounts, ENV) : command);
  };
}

const projects = new Map<string, string>();
const roots = new Map<string, string>();
const once = new Map<string, number>();

export async function registerRepository(folder: string, project: string) {
  const root = await realpath(folder);
  projects.set(root, project);
  return root;
}

export async function allowRepository(folder: string, project: string, signal?: AbortSignal) {
  const root = await registerRepository(folder, project);
  let temporary = once.has(root);
  if (!temporary && !trustedRepository(project, root)) {
    await requirePermission(project, { kind: "repository", text: root }, signal);
    temporary = !trustedRepository(project, root);
  }
  if (temporary) once.set(root, (once.get(root) ?? 0) + 1);
  const release = () => {
    if (!temporary) return;
    temporary = false;
    const remaining = (once.get(root) ?? 1) - 1;
    if (remaining === 0) once.delete(root);
    else once.set(root, remaining);
  };
  try {
    await checkSandbox(project, root, signal);
    return release;
  } catch (error) {
    release();
    throw error;
  }
}

export async function checkSandbox(
  project: string,
  folder: string,
  signal?: AbortSignal,
  shareNetwork = false,
  start = execute,
) {
  if (!sandboxOn(project)) return;
  const command = sandbox(
    "/work",
    ["/usr/bin/true"],
    [{ from: folder, to: "/work" }],
    {},
    shareNetwork,
  );
  const started = await start(folder, command).then(
    ({ code }) => code === 0,
    () => false,
  );
  if (!started) await requirePermission(project, { kind: "sandbox", text: "" }, signal);
}

export async function registerWorktree(folder: string, copy: string) {
  const root = await realpath(folder);
  const path = await realpath(copy);
  if (root !== path) roots.set(path, root);
}

export const runGit = gitRunner({
  trust: (root) => {
    const project = projects.get(root);
    return project !== undefined && (once.has(root) || trustedRepository(project, root));
  },
  worktrees: WORKTREES,
  isolate: (root) => sandboxOn(projects.get(root) ?? ""),
  roots,
});
