import { expect, test } from "bun:test";
import { handler, lodgesOver } from "#api";
import { CountingIds } from "../app/fakes.ts";
import { isolateGit } from "../git/isolated.ts";
import { bareRemote, git } from "../git/repos.ts";
import { draft } from "./person-fixtures.ts";
import { world } from "./world.ts";

isolateGit();
test("the_export_to_git_leaves_work_threads_out", async () => {
  const w = await world();
  await w.createProject("moved", {});
  const issued = await w.asPerson("token-issue", { project: "moved", label: "t", role: null });
  const token = (await issued.text().then(JSON.parse)).result.secret as string;
  const asked: [string, string][] = [];
  const fetch = handler({
    ...w.options,
    lodgeFor: lodgesOver(w.projects, w.clock, new CountingIds(), (project) => ({
      exists: async (id) => {
        asked.push([project, id]);
        return id === "k-aaaaaa";
      },
    })),
  });
  const call = async (operation: string, body: Record<string, unknown>) => {
    const r = await fetch(w.request(operation, { project: "moved", ...body }, token));
    expect(r.status).toBe(200);
    return (await r.text().then(JSON.parse)).result.ids[0] as string;
  };
  const target = { repository: bareRemote(), branch: "records", remote: null };
  expect((await w.asPerson("export-target", { project: "moved", target })).status).toBe(200);
  await w.exporters.settled();
  const decision = await call("add", { drafts: [["d.md", draft("reviewer")]] });
  const message = { raises: "question", by: "coordinator", text: "Which?" };
  const work = await call("ask", { ref: "k-aaaaaa", ...message });
  const record = await call("ask", { ref: decision, ...message });
  await w.exporters.settled();
  const names = git(target.repository, "ls-tree", "-r", "--name-only", "records").split("\n");
  expect(names).toContain(`lodge/threads/${record}.md`);
  expect(names.filter((name) => name.includes(work) || !name.startsWith("lodge/"))).toEqual([]);
  expect(asked).toEqual([["moved", "k-aaaaaa"]]);
  expect(w.logs).toEqual([]);
  await w.database.close();
});
