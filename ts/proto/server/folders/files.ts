import { lstat, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";

import { openProjectFile } from "./open.ts";

const LIST_MOST = 400;
const READ_LINES = 400;
const HITS_MOST = 100;
const HIT_LENGTH = 200;
const FILE_BYTES = 1_000_000;
const SCAN_MOST = 2000;
const SKIPPED = "node_modules";

async function git(folder: string, args: readonly string[]) {
  const run = Bun.spawn(["git", "-C", folder, ...args], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "ignore",
  });
  const out = await new Response(run.stdout).text();
  return { code: await run.exited, out };
}
const isRepository = async (folder: string) =>
  (await git(folder, ["rev-parse", "--is-inside-work-tree"])).out.trim() === "true";
// A name that starts with a dot is kept from a session: settings, secrets, and git's own folder.
const hidden = (path: string) => path.split(/[\\/]/u).some((part) => part.startsWith("."));
const lines = (text: string) => text.split("\n").filter((line) => line !== "");

function outside(within: string) {
  return within === ".." || within.startsWith(".." + sep) || isAbsolute(within);
}

async function inside(root: string, path: string) {
  if (isAbsolute(path))
    throw new Error("give a path inside the project's folder, such as src/main.ts");
  const named = join(root, path);
  const within = relative(root, named);
  if (outside(within)) throw new Error(`${path} is outside the project's folder`);
  if (hidden(within)) throw new Error(`${path} is hidden, and hidden files are not read`);
  const real = await realpath(named).catch(() => null);
  if (real === null) throw new Error(`nothing at ${path} in the project's folder`);
  if (outside(relative(root, real))) throw new Error(`${path} is outside the project's folder`);
  if (real !== named) throw new Error(`${path} leads through a link, and links are not read`);
  return { real, within: within || "." };
}

async function plain(root: string, paths: readonly string[]): Promise<string[]> {
  const kept = await Promise.all(
    paths.map(async (path) => {
      try {
        const { real } = await inside(root, path);
        return (await lstat(real)).isFile() ? [path] : [];
      } catch {
        return [];
      }
    }),
  );
  return kept.flat();
}
// The files a folder holds under a path, by their paths from the folder. In a repository these
// are the files git does not ignore; elsewhere all that are not hidden.
async function filesUnder(root: string, within: string): Promise<string[]> {
  if (await isRepository(root)) {
    const listed = await git(root, [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "--",
      within,
    ]);
    return plain(root, lines(listed.out));
  }
  const found: string[] = [];
  const scan = new Bun.Glob("**/*").scan({ cwd: join(root, within), onlyFiles: true });
  for await (const path of scan) {
    const whole = within === "." ? path : join(within, path);
    if (!whole.split(sep).includes(SKIPPED)) found.push(whole);
    if (found.length >= SCAN_MOST) break;
  }
  return plain(root, found.sort());
}
// A file's text, or a refusal where it is no text a session should read.
async function textOf(real: string, path: string): Promise<string> {
  const handle = await openProjectFile(real);
  try {
    const about = await handle.stat();
    if (about.isDirectory()) throw new Error(`${path} is a folder: list it with files-list`);
    if (!about.isFile()) throw new Error(`${path} is not a regular file`);
    if (about.size > FILE_BYTES) throw new Error(`${path} is too large to read here`);
    const text = await handle.readFile({ encoding: "utf8" });
    if (text.includes("\0")) throw new Error(`${path} is not a text file`);
    return text;
  } finally {
    await handle.close();
  }
}

// What a session may read of a project's folder: it lists, reads, and searches, never writes,
// and never leaves the folder.
export const projectFiles = {
  async list(folder: string, under = ".") {
    const root = await realpath(folder);
    const { within } = await inside(root, under);
    const files = await filesUnder(root, within);
    return { files: files.slice(0, LIST_MOST), more: Math.max(0, files.length - LIST_MOST) };
  },
  async read(folder: string, path: string, from = 1) {
    const root = await realpath(folder);
    const { real, within } = await inside(root, path);
    if (
      (await isRepository(root)) &&
      (await git(root, ["check-ignore", "-q", "--", real])).code === 0
    )
      throw new Error(`${path} is ignored by git, and ignored files are not read`);
    const all = (await textOf(real, path)).split("\n");
    const start = Math.max(1, Math.floor(from));
    const shown = all.slice(start - 1, start - 1 + READ_LINES);
    return {
      path: within,
      from: start,
      text: shown.join("\n"),
      more: Math.max(0, all.length - (start - 1) - shown.length),
    };
  },
  // The lines that hold a text, whatever its case.
  async search(folder: string, text: string, under = ".") {
    const root = await realpath(folder);
    const { within } = await inside(root, under);
    const wanted = text.toLowerCase();
    const hits: { path: string; line: number; text: string }[] = [];
    let more = 0;
    for (const path of await filesUnder(root, within)) {
      const read = await textOf(join(root, path), path).catch(() => null);
      if (read === null) continue;
      read.split("\n").forEach((line, index) => {
        if (!line.toLowerCase().includes(wanted)) return;
        if (hits.length < HITS_MOST)
          hits.push({ path, line: index + 1, text: line.trim().slice(0, HIT_LENGTH) });
        else more += 1;
      });
    }
    return { hits, more };
  },
};
