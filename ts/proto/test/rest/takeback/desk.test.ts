import { describe, expect, test } from "bun:test";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { branchOperations } from "../../../server/takeback/branches.ts";
import { takeBackDesk } from "../../../server/takeback/desk.ts";
import { event as call, repository } from "../fixture.ts";

function garden(use: (fixture: Awaited<ReturnType<typeof prepare>>) => Promise<void>) {
  return repository(async (folder, git) => use(await prepare(folder, git)));
}

async function prepare(folder: string, git: (...args: string[]) => string) {
  git("add", "-A");
  const tree = git("write-tree");
  const base = git("commit-tree", tree, "-m", "Garden plan");
  const shelf = git("commit-tree", tree, "-p", base, "-m", "Seed shelf");
  const bed = git("commit-tree", tree, "-p", base, "-m", "Garden bed");
  git("update-ref", "refs/heads/main", base);
  git("branch", "shelf", shelf);
  git("branch", "bed", bed);
  const own = { kind: "call", by: "session" } as const;
  const events = [
    call("seeds", { ...own, tool: "part", name: "Seeds", text: "" }),
    call("beds", { ...own, tool: "part", name: "Beds", text: "" }),
    call("seeds-plan", { ...own, tool: "part-plan", part: "seeds", task: "shelf-task" }),
    call("beds-plan", { ...own, tool: "part-plan", part: "beds", task: "bed-task" }),
    call("shelf-step", {
      ...own,
      tool: "step",
      part: "seeds",
      name: "Seed shelf",
      text: "",
      shows: "",
    }),
    call("bed-step", {
      ...own,
      tool: "step",
      part: "beds",
      name: "Garden bed",
      text: "",
      shows: "",
      needs: [{ on: "shelf-step", of: "built" }],
    }),
    call("shelf-built", {
      ...own,
      tool: "built",
      step: "shelf-step",
      outcome: "built",
      text: "",
      files: [],
      branch: "shelf",
      commit: shelf,
    }),
    call("bed-built", {
      ...own,
      tool: "built",
      step: "bed-step",
      outcome: "built",
      text: "",
      files: [],
      branch: "bed",
      commit: bed,
    }),
  ];
  const notes = { before: async () => {} };
  const desk = takeBackDesk(
    {
      events: () => events,
      note: async (_, event) => {
        await notes.before();
        events.push(call(`note-${events.length}`, event));
      },
      folder: () => folder,
      builds: { halt: () => [], build: async () => {} },
      chats: { busy: () => false, undoRecords: async () => [], restart: () => {} },
    },
    branchOperations(async (path, args) => {
      try {
        return {
          code: 0,
          out: git("-C", path, "-c", "core.hooksPath=/dev/null", ...args),
          err: "",
        };
      } catch (error) {
        return { code: 1, out: "", err: String(error) };
      }
    }),
  );
  const take = { project: "garden", what: { kind: "build", step: "shelf-step" }, keep: true };
  const preview = async () => (await desk.answer("takeback-preview", take)) as { token: string };
  const confirm = async () => desk.answer("takeback", { ...take, token: (await preview()).token });
  return { desk, take, events, folder, git, base, shelf, bed, preview, confirm, notes };
}

describe("take-back desk", () => {
  test("leaves all branches and the chat unchanged when a dependent branch is missing", () =>
    garden(async ({ desk, take, events, git, shelf, preview }) => {
      const { token } = await preview();
      const before = [...events];
      expect(await desk.answer("takeback-preview", take)).toMatchObject({
        branches: ["shelf", "bed"],
      });
      git("branch", "-D", "bed");
      await expect(desk.answer("takeback", { ...take, token })).rejects.toThrow();
      expect(git("rev-parse", "shelf")).toBe(shelf);
      expect(events).toEqual(before);
    }));

  test("preserves all saved refs when a dependent branch has moved, so restore can be retried", () =>
    garden(async ({ desk, confirm, events, git, base, shelf, bed }) => {
      await confirm();
      const kept = events.at(-1);
      if (kept?.kind !== "call" || kept.tool !== "take-back") throw new Error("Missing kept run");
      expect(kept.branches).toHaveLength(2);
      const bring = { project: "garden", run: kept.id };
      git("branch", "-f", "bed", bed);
      await expect(desk.answer("takeback-bring", bring)).rejects.toThrow("built on this part");
      expect(git("rev-parse", "shelf")).toBe(base);
      for (const branch of kept.branches)
        expect(git("rev-parse", String(branch.ref))).toBe(branch.from);
      expect(events.at(-1)).toBe(kept);
      git("branch", "-f", "bed", base);
      await desk.answer("takeback-bring", bring);
      expect(git("rev-parse", "shelf")).toBe(shelf);
      expect(git("rev-parse", "bed")).toBe(bed);
      expect(events.at(-1)).toMatchObject({ tool: "bring-back", run: kept.id });
    }));

  test("rolls back a branch changed before a Git ref lock stops a later update", () =>
    garden(async ({ confirm, events, folder, git, shelf, bed }) => {
      const before = [...events];
      await writeFile(join(folder, ".git", "refs", "heads", "bed.lock"), "");
      await expect(confirm()).rejects.toThrow("cannot lock ref");
      expect(git("rev-parse", "shelf")).toBe(shelf);
      expect(git("rev-parse", "bed")).toBe(bed);
      expect(git("for-each-ref", "refs/lodge/")).toBe("");
      expect(events).toEqual(before);
    }));

  test("restores index and files if a checked-out ref cannot move", () =>
    garden(async ({ confirm, events, folder, git, shelf }) => {
      git("checkout", "bed");
      await writeFile(join(folder, "labels.txt"), "Seeds in jars");
      git("add", "labels.txt");
      const tree = git("write-tree");
      const built = git("commit-tree", tree, "-p", git("rev-parse", "main"), "-m", "Label seeds");
      git("reset", "--hard", built);
      const builtAt = events.findIndex(({ id }) => id === "bed-built");
      const build = events[builtAt];
      if (build?.kind !== "call" || build.tool !== "built") throw new Error("Missing bed build");
      events[builtAt] = { ...build, commit: built };
      const before = [...events];
      await writeFile(join(folder, ".git", "refs", "heads", "bed.lock"), "");
      await expect(confirm()).rejects.toThrow("cannot lock ref");
      expect(git("rev-parse", "shelf")).toBe(shelf);
      expect(git("rev-parse", "bed")).toBe(built);
      expect(git("status", "--porcelain")).toBe("");
      expect(await Bun.file(join(folder, "labels.txt")).text()).toBe("Seeds in jars");
      expect(git("for-each-ref", "refs/lodge/")).toBe("");
      expect(events).toEqual(before);
    }));

  test("updates a checked-out branch and its files in both directions", () =>
    garden(async ({ desk, confirm, events, folder, git, base }) => {
      const copy = join(folder, "..", "shelf-copy");
      git("worktree", "add", copy, "shelf");
      await writeFile(join(copy, "shelf.txt"), "Seeds in jars");
      git("-C", copy, "add", "shelf.txt");
      const tree = git("-C", copy, "write-tree");
      const built = git("commit-tree", tree, "-p", base, "-m", "Store the seeds");
      git("-C", copy, "reset", "--hard", built);
      const builtAt = events.findIndex(({ id }) => id === "shelf-built");
      const build = events[builtAt];
      if (build?.kind !== "call" || build.tool !== "built") throw new Error("Missing shelf build");
      events[builtAt] = { ...build, commit: built };
      await confirm();
      expect(await Bun.file(join(copy, "shelf.txt")).exists()).toBe(false);
      const run = events.at(-1)?.id;
      const lock = join(folder, ".git", "refs", "heads", "shelf.lock");
      await writeFile(lock, "");
      await expect(desk.answer("takeback-bring", { project: "garden", run })).rejects.toThrow(
        "cannot lock ref",
      );
      expect(await Bun.file(join(copy, "shelf.txt")).exists()).toBe(false);
      expect(git("-C", copy, "status", "--porcelain")).toBe("");
      await rm(lock);
      await desk.answer("takeback-bring", { project: "garden", run });
      expect(await Bun.file(join(copy, "shelf.txt")).text()).toBe("Seeds in jars");
      expect(git("for-each-ref", "refs/lodge/")).toBe("");
    }));

  test("discards an unmerged index and cleans untracked files", () =>
    garden(async ({ desk, take, preview, folder, git }) => {
      git("checkout", "bed");
      await writeFile(join(folder, "conflict.txt"), "Seeds in rows");
      const object = git("hash-object", "-w", "conflict.txt");
      git("update-index", "--index-info", `input:100644 ${object} 2\tconflict.txt\n`);
      await writeFile(join(folder, "untracked.txt"), "Seeds in jars");
      await desk.answer("takeback", { ...take, token: (await preview()).token, keep: false });
      expect(git("status", "--porcelain")).toBe("");
      expect(await Bun.file(join(folder, "untracked.txt")).exists()).toBe(false);
    }));

  test("refuses an unknown take-back target", () =>
    garden(async ({ desk, take }) => {
      await expect(desk.answer("takeback", { ...take, what: { kind: "made-up" } })).rejects.toThrow(
        "cannot be taken back",
      );
    }));

  test("leaves a kept run retryable when a later restore hits a Git ref lock", () =>
    garden(async ({ desk, confirm, events, folder, git, base }) => {
      await confirm();
      const kept = events.at(-1);
      if (kept?.kind !== "call" || kept.tool !== "take-back") throw new Error("Missing kept run");
      const lock = join(folder, ".git", "refs", "heads", "bed.lock");
      await writeFile(lock, "");
      await expect(
        desk.answer("takeback-bring", { project: "garden", run: kept.id }),
      ).rejects.toThrow("cannot lock ref");
      expect(git("rev-parse", "shelf")).toBe(base);
      expect(git("rev-parse", "bed")).toBe(base);
      expect(events.at(-1)).toBe(kept);
      for (const { ref, from } of kept.branches) expect(git("rev-parse", String(ref))).toBe(from);
    }));
});

test("rejects a preview token when a branch head changes without changing chat", () =>
  garden(async ({ desk, take, preview, events, git, shelf, base }) => {
    const { token } = await preview();
    const before = [...events];
    git("branch", "-f", "bed", base);
    await expect(desk.answer("takeback", { ...take, token })).rejects.toThrow("Review it again");
    expect(git("rev-parse", "shelf")).toBe(shelf);
    expect(events).toEqual(before);
  }));

test("keeps refs while the chat write is pending and rolls back if it fails", () =>
  garden(async ({ desk, take, preview, events, git, shelf, bed, notes }) => {
    const before = [...events];
    const entered = Promise.withResolvers<void>();
    const saved = Promise.withResolvers<void>();
    notes.before = () => {
      entered.resolve();
      return saved.promise;
    };
    const begun = desk.answer("takeback", { ...take, token: (await preview()).token, keep: false });
    await entered.promise;
    expect(git("for-each-ref", "refs/lodge/recovery").split("\n")).toHaveLength(2);
    saved.reject(new Error("Chat could not be saved."));
    await expect(begun).rejects.toThrow("Chat could not be saved.");
    expect(git("rev-parse", "shelf")).toBe(shelf);
    expect(git("rev-parse", "bed")).toBe(bed);
    expect(events).toEqual(before);
  }));
