import { copyFile, cp, lstat, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const files = async (path: string) => (await readdir(path)).filter((name) => name !== ".git");

export async function saveWorktree(path: string, index: string) {
  const saved = await mkdtemp(join(tmpdir(), "lodge-takeback-"));
  const contents = join(saved, "worktree");
  const savedIndex = join(saved, "index");
  try {
    await cp(path, contents, {
      recursive: true,
      verbatimSymlinks: true,
      filter: (source) => source !== join(path, ".git"),
    });
    const present = await lstat(index).then(
      (entry) => {
        if (!entry.isFile())
          throw new Error(
            "Git could not save the changes waiting to be committed. Check the working copy and try again.",
          );
        return true;
      },
      (error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
        return false;
      },
    );
    if (present) await copyFile(index, savedIndex);
    return {
      async restore() {
        for (const name of await files(path))
          await rm(join(path, name), { recursive: true, force: true });
        await cp(contents, path, { recursive: true, verbatimSymlinks: true });
        if (present) await copyFile(savedIndex, index);
        else await rm(index, { force: true });
      },
      remove: () => rm(saved, { recursive: true, force: true }),
    };
  } catch (error) {
    await rm(saved, { recursive: true, force: true });
    throw error;
  }
}
