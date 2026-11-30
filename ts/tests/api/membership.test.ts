import { expect, test } from "bun:test";
import { issueToken } from "#api";
import { storedReply } from "./person-fixtures.ts";
import { world } from "./world.ts";

async function elsewhere() {
  const w = await world();
  await w.projects.create("elsewhere", "bea");
  const theirs = await issueToken(w.options, "elsewhere", "theirs", null);
  const agent = async (
    operation: string,
    body: Record<string, unknown>,
    secret = theirs.secret,
  ) => {
    const r = await w.fetch(w.request(operation, { project: "elsewhere", ...body }, secret));
    const answer = (await r.json()) as { result: Record<string, unknown> };
    expect(r.status, JSON.stringify(answer)).toBe(200);
    return answer.result;
  };
  const person = async (operation: string, body: Record<string, unknown> = {}) => {
    const r = await w.asPerson(operation, { project: "elsewhere", ...body });
    return { status: r.status, answer: await r.json() };
  };
  return { w, agent, person };
}
const refused = {
  status: 403,
  answer: { error: { kind: "forbidden", message: "ada is not a member of project elsewhere" } },
};

test("a_person_reaches_no_project_she_is_not_a_member_of", async () => {
  const { w, agent, person } = await elsewhere();
  const task = (await agent("task-new", { title: "Theirs" }))["id"];
  const started = await agent("session-start", { task, agent: "claude-code" });
  const token = started["token"] as string;
  const thread = (
    (await agent("session-ask", { by: "planner", text: "Q?" }, token))["ids"] as string[]
  )[0];
  const seq = (
    await storedReply(
      w,
      { thread: thread ?? "", by: "bea", where: "chat", text: "bea held" },
      "elsewhere",
    )
  ).held;
  expect(await person("search")).toEqual(refused);
  expect(await person("thread", { ref: thread })).toEqual(refused);
  expect(await person("reply", { thread, by: "coordinator", text: "from ada" })).toEqual(refused);
  expect(await person("reply", { thread, by: "ada", text: "from ada" })).toEqual(refused);
  expect(await person("held")).toEqual(refused);
  expect(await person("approve", { seq })).toEqual(refused);
  expect(await person("decline", { seq, reason: "no" })).toEqual(refused);
  expect(await person("confirm", { ids: [task], words: "yes" })).toEqual(refused);
  expect(await person("token-issue", { label: "mine", role: null })).toEqual(refused);
  expect(await person("export-target", { target: null })).toEqual(refused);
  expect(await person("import", { repository: "/nowhere", rev: "main" })).toEqual(refused);
  expect((await agent("session-messages", {}, token))["messages"]).toEqual([]);
  await w.database.close();
});

test("a_person_still_issues_a_token_to_create_a_new_project", async () => {
  const { w } = await elsewhere();
  const r = await w.asPerson("token-issue", { project: "fresh", label: "create", role: null });
  expect(r.status).toBe(200);
  await w.database.close();
});
