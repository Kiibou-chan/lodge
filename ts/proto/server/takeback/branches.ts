import { randomUUID } from "node:crypto";
import type { SetBack } from "../../shared/planCalls.ts";
import { serialRepository } from "../builds/git.ts";
import { registerWorktree, runGit } from "../builds/gitProcess.ts";
import type { Reach } from "./reach.ts";
import { saveWorktree } from "./worktreeState.ts";

export function branchOperations(run = runGit) {
  async function git(folder: string, ...args: string[]) {
    const { code, out, err } = await run(folder, args);
    if (code !== 0)
      throw new Error(
        `Git could not update the work for this run. Check the Git error and try again. ${err}`,
      );
    return out;
  }

  const head = (branch: string) => `refs/heads/${branch}`;
  const commit = (folder: string, name: string) =>
    git(folder, "rev-parse", "--verify", "--end-of-options", `${name}^{commit}`);

  async function worktrees(folder: string) {
    const listed = await git(folder, "worktree", "list", "--porcelain", "-z");
    const paths = new Map<string, string>();
    let path: string | undefined;
    for (const field of listed.split("\0")) {
      if (field.startsWith("worktree ")) path = field.slice("worktree ".length);
      if (path !== undefined && field.startsWith("branch "))
        paths.set(field.slice("branch ".length), path);
      if (path !== undefined && field.startsWith("branch ") && run === runGit)
        await registerWorktree(folder, path);
    }
    return paths;
  }

  interface Move {
    readonly branch: string;
    readonly path: string | undefined;
    readonly from: string;
    readonly to: string;
  }

  async function preflight(
    folder: string,
    targets: readonly {
      branch: string;
      to: string;
      expected?: string | undefined;
      saved?: string;
    }[],
  ): Promise<Move[]> {
    const paths = await worktrees(folder);
    return Promise.all(
      targets.map(async ({ branch, to, expected, saved }) => {
        const [from, target] = await Promise.all([
          commit(folder, head(branch)),
          commit(folder, to),
        ]);
        if (expected !== undefined && from !== expected)
          throw new Error("Something was built on this part since. Take that back first.");
        if (saved !== undefined && saved !== target)
          throw new Error(
            "The saved work no longer matches this run. Reload the page and try again.",
          );
        const path = paths.get(head(branch));
        if (path !== undefined && (await git(path, "symbolic-ref", "HEAD")) !== head(branch))
          throw new Error("The working copy has changed branches. Reload the page and try again.");
        return { branch, path, from, to: target };
      }),
    );
  }

  async function checkWorktree(folder: string, branch: string, path: string, from: string) {
    if (
      (await commit(folder, head(branch))) !== from ||
      (await git(path, "symbolic-ref", "HEAD")) !== head(branch)
    ) {
      throw new Error(
        "The working copy changed while updating this run. Reload the page and try again.",
      );
    }
  }

  type Undo = () => Promise<void>;

  async function transaction(task: (undo: Undo[]) => Promise<void>) {
    const undo: Undo[] = [];
    try {
      await task(undo);
    } catch (error) {
      const failed: unknown[] = [];
      for (const restore of undo.reverse()) {
        try {
          await restore();
        } catch (error) {
          failed.push(error);
        }
      }
      if (failed.length > 0)
        throw new AggregateError(
          [error, ...failed],
          "Some branches could not be put back. Their saved copies are kept; try again, or restore them in Git.",
        );
      throw error;
    }
  }

  async function moveWithUndo(folder: string, { branch, from, to, path }: Move, undo: Undo[]) {
    if (path === undefined) {
      await git(folder, "update-ref", head(branch), to, from);
      undo.push(async () => {
        await git(folder, "update-ref", head(branch), from, to);
      });
      return;
    }
    await checkWorktree(folder, branch, path, from);
    // A failed hard reset can have updated the worktree without moving the branch.
    undo.push(async () => {
      const current = await commit(folder, head(branch));
      if (current !== from && current !== to)
        throw new Error("The branch changed again. Check it before retrying.");
      await checkWorktree(folder, branch, path, current);
      if (current === to) await git(folder, "update-ref", head(branch), from, to);
      await git(path, "read-tree", "--reset", "-u", from);
    });
    await git(path, "reset", "--hard", to);
  }

  async function saveUnfinished(folder: string, change: Move, undo: Undo[]) {
    const { branch, path, from } = change;
    if (path === undefined) return from;
    await checkWorktree(folder, branch, path, from);
    if ((await git(path, "status", "--porcelain")) === "") return from;
    const indexTree = await git(path, "write-tree");
    let saved = from;
    undo.push(async () => {
      await checkWorktree(folder, branch, path, saved);
      if (saved !== from) await git(folder, "update-ref", head(branch), from, saved);
      await git(path, "read-tree", indexTree);
    });
    await git(path, "add", "-A");
    const tree = await git(path, "write-tree");
    const commit = await git(
      path,
      "commit-tree",
      tree,
      "-p",
      from,
      "-m",
      "Unfinished work before taking back a build",
    );
    await git(folder, "update-ref", head(branch), commit, from);
    saved = commit;
    return saved;
  }

  async function setBackBranches(
    folder: string,
    targets: readonly (Reach["branches"][number] & { expected?: string | undefined })[],
    keep: boolean,
    record: (branches: readonly SetBack[]) => void | Promise<void>,
    halt: () => void | Promise<void>,
  ) {
    const initialHeads = await preflight(folder, targets);
    await halt();
    await serialRepository(folder, () =>
      setBack(
        folder,
        targets.map((target, index) => ({
          ...target,
          expected: initialHeads[index]?.from,
        })),
        keep,
        record,
      ),
    );
  }

  async function setBack(
    folder: string,
    targets: readonly (Reach["branches"][number] & { expected?: string | undefined })[],
    keep: boolean,
    record: (branches: readonly SetBack[]) => void | Promise<void>,
  ) {
    const prepared = await preflight(folder, targets);
    const refs: string[] = [];
    const snapshots: Awaited<ReturnType<typeof saveWorktree>>[] = [];
    let acknowledged = false;
    let rollbackFailed = false;
    const branches: SetBack[] = [];
    try {
      await transaction(async (undo) => {
        for (const [index, initial] of prepared.entries()) {
          const part = targets[index]?.part ?? "";
          const { branch, from, to } = initial;
          const ref = `refs/lodge/${keep ? "kept" : "recovery"}/${randomUUID()}`;
          await git(folder, "update-ref", ref, from);
          refs.push(ref);
          if (initial.path && (await git(initial.path, "status", "--porcelain")) !== "") {
            const index = await git(
              initial.path,
              "rev-parse",
              "--path-format=absolute",
              "--git-path",
              "index",
            );
            const state = await saveWorktree(initial.path, index);
            snapshots.push(state);
            undo.push(state.restore);
          }
          const saved = keep ? await saveUnfinished(folder, initial, undo) : from;
          if (saved !== from) await git(folder, "update-ref", ref, saved, from);
          await moveWithUndo(folder, { ...initial, from: saved }, undo);
          if (initial.path) await git(initial.path, "clean", "-fd");
          branches.push({ part, branch, from: saved, to, ref: keep ? ref : null });
        }
        const written = record(branches);
        await written;
        acknowledged = written !== undefined;
      });
    } catch (error) {
      rollbackFailed = error instanceof AggregateError;
      if (!rollbackFailed) await clearRefs(folder, refs);
      throw error;
    } finally {
      if (!rollbackFailed) await Promise.all(snapshots.map((state) => state.remove()));
    }
    if (!keep && acknowledged) await clearRefs(folder, refs);
  }

  async function restoreBranches(
    folder: string,
    saved: readonly SetBack[],
    record: () => void | Promise<void>,
  ) {
    return serialRepository(folder, () => restore(folder, saved, record));
  }

  async function restore(
    folder: string,
    saved: readonly SetBack[],
    record: () => void | Promise<void>,
  ) {
    const kept = saved.flatMap(({ branch, to, from, ref }) =>
      ref === null ? [] : [{ branch, to: ref, expected: to, saved: from }],
    );
    const moves = await preflight(folder, kept);
    for (const { path } of moves)
      if (path !== undefined && (await git(path, "status", "--porcelain")) !== "")
        throw new Error(
          "Save the unfinished changes in the working copy before bringing back this run.",
        );
    let acknowledged = false;
    await transaction(async (undo) => {
      for (const change of moves) await moveWithUndo(folder, change, undo);
      const written = record();
      await written;
      acknowledged = written !== undefined;
    });
    if (acknowledged)
      await clearRefs(
        folder,
        kept.map(({ to }) => to),
      );
  }

  async function clearRefs(folder: string, refs: readonly string[]) {
    for (const ref of refs) {
      try {
        await git(folder, "update-ref", "-d", ref);
      } catch (error) {
        console.error("Could not remove a take-back ref", ref, error);
      }
    }
  }
  const heads = (folder: string, targets: Reach["branches"]) =>
    Promise.all(targets.map(({ branch }) => commit(folder, head(branch))));
  const parent = (folder: string, hash: string) => git(folder, "rev-parse", `${hash}^`);
  return { clearRefs, restoreBranches, setBackBranches, heads, parent, preflight };
}
