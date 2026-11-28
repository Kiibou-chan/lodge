import { afterEach, expect, test } from "bun:test";
import { person } from "#app";
import { writeThread } from "#core";
import { thread } from "../core/builders.ts";
import { isolateGit } from "../git/isolated.ts";
import { bareRemote, git, removeTemporaryFolders } from "../git/repos.ts";
import { draft } from "./person-fixtures.ts";
import { world } from "./world.ts";

afterEach(removeTemporaryFolders);

isolateGit();
test("the_export_to_git_leaves_work_threads_out", async () => {
  const w = await world();
  await w.createProject("moved", {});
  const issued = await w.asPerson("token-issue", { project: "moved", label: "t", role: null });
  const token = (await issued.text().then(JSON.parse)).result.secret as string;
  const call = (operation: string, body: Record<string, unknown>) =>
    w.fetch(w.request(operation, { project: "moved", ...body }, token));
  const target = { repository: bareRemote(), branch: "records", remote: null };
  expect((await w.asPerson("export-target", { project: "moved", target })).status).toBe(200);
  await w.exporters.settled();
  const added = await call("add", { drafts: [["d.md", draft("reviewer")]] });
  const decision = (await added.text().then(JSON.parse)).result.ids[0] as string;
  const message = { raises: "question", by: "coordinator", text: "Which?" };
  const refused = await call("ask", { ref: "k-aaaaaa", ...message });
  expect(refused.status).toBe(404);
  expect((await refused.text().then(JSON.parse)).error.message).toBe("no task named k-aaaaaa");
  const store = w.projects.storeFor("moved", person("ada"));
  const text = writeThread(thread({ id: "q-999999", about: "k-aaaaaa" }), undefined, "work items");
  await store.publishWorkThread(
    { id: "q-999999", about: "k-aaaaaa", base: null, text, messages: 1 },
    "ask",
  );
  const asked = await call("ask", { ref: decision, ...message });
  const record = (await asked.text().then(JSON.parse)).result.ids[0] as string;
  await w.exporters.settled();
  const names = git(target.repository, "ls-tree", "-r", "--name-only", "records").split("\n");
  expect(names).toContain(`lodge/threads/${record}.md`);
  expect(names.filter((name) => name.includes("q-999999") || !name.startsWith("lodge/"))).toEqual(
    [],
  );
  expect(w.logs).toEqual([]);
  await w.database.close();
});
