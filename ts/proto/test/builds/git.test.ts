import { describe, expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gitRunner } from "../../server/builds/gitProcess.ts";
import { repository } from "../rest/fixture.ts";
import { scratch } from "./fixtures.ts";

describe("build Git", () => {
  test("refuses an untrusted repository before running Git", () =>
    scratch(async (path) => {
      let calls = 0;
      const git = gitRunner({
        trust: () => false,
        isolate: () => true,
        worktrees: path,
        execute: async () => {
          calls++;
          return { code: 0, out: "", err: "" };
        },
      });
      await expect(git(path, ["add", "-A"])).rejects.toThrow("trusted");
      expect(calls).toBe(0);
    }));

  test("mounts a separate Git directory for a trusted checkout", () =>
    scratch(async (path) => {
      const checkout = join(path, "shelf");
      const metadata = join(path, "metadata");
      await mkdir(checkout);
      await mkdir(metadata);
      const commands: (readonly string[])[] = [];
      const git = gitRunner({
        trust: (root) => root === checkout,
        isolate: () => true,
        worktrees: join(path, "copies"),
        execute: async (_cwd, argv) => {
          commands.push(argv);
          return { code: 0, out: metadata, err: "" };
        },
      });
      await git(checkout, ["add", "-A"]);
      const argv = commands.at(-1) ?? [];
      expect(argv[0]).toBe("/usr/bin/bwrap");
      expect(
        argv.some(
          (entry, index) =>
            entry === "--bind" && argv[index + 1] === metadata && argv[index + 2] === metadata,
        ),
      ).toBe(true);
    }));
});

const namespaces =
  Bun.spawnSync(
    [
      "/usr/bin/bwrap",
      "--unshare-net",
      "--ro-bind",
      "/",
      "/",
      "--dev",
      "/dev",
      "--proc",
      "/proc",
      "true",
    ],
    { stderr: "ignore" },
  ).exitCode === 0;

test.skipIf(!namespaces)("runs a selected smudge filter inside the checkout sandbox", () =>
  repository(async (folder, git) => {
    const copies = join(folder, "..", "copies");
    const copy = join(copies, "shelf");
    const outside = join(folder, "..", "outside.txt");
    await writeFile(outside, "Seed stock");
    await writeFile(join(folder, ".gitattributes"), "*.seed filter=seed\n");
    await writeFile(join(folder, "shelf.seed"), "Carrot\n");
    git(
      "config",
      "--local",
      "filter.seed.smudge",
      `printf 'sorted\\n'; if test -r '${outside}'; then printf 'visible\\n'; fi`,
    );
    git("add", "-A");
    git("commit", "-m", "Seed shelf");
    const run = gitRunner({
      trust: (root) => root === folder,
      isolate: () => true,
      worktrees: copies,
    });
    const result = await run(folder, ["worktree", "add", "-b", "shelf", copy, "HEAD"], copy);
    expect(result).toMatchObject({ code: 0, err: expect.not.stringContaining("bwrap:") });
    expect(await Bun.file(join(copy, "shelf.seed")).text()).toBe("sorted\n");
  }),
);

test("uses a separate Git directory when creating and reopening a working copy", () =>
  repository(async (folder, git) => {
    const metadata = join(folder, "..", "metadata");
    const worktrees = join(folder, "..", "copies");
    const copy = join(worktrees, "shelf");
    git("init", "--separate-git-dir", metadata, folder);
    await writeFile(join(folder, "shelf.seed"), "Carrot");
    git("add", "shelf.seed");
    git("commit", "-m", "Seed shelf");
    const run = gitRunner({ trust: (root) => root === folder, isolate: () => false, worktrees });
    const checkout = await run(folder, ["worktree", "add", "-b", "shelf", copy, "HEAD"], copy);
    expect(checkout.code).toBe(0);
    expect(await Bun.file(join(copy, "shelf.seed")).text()).toBe("Carrot");
    expect(await run(copy, ["rev-parse", "--abbrev-ref", "HEAD"])).toMatchObject({
      code: 0,
      out: "shelf",
    });
  }));
