import { expect, test } from "bun:test";
import { person } from "#app";
import { SESSION_COOKIE, world } from "./world.ts";

async function seeded() {
  const w = await world();
  for (const [id, assignee] of [
    ["k-tap000", "ada"],
    ["k-sab000", "ada"],
  ] as const)
    await w.options.tasks.change("work", person("ada"), {
      change: "created",
      id,
      title: "Draw the page",
      text: "",
      kind: "task",
      parent: null,
      assignee,
      step: "sketch",
      builtFrom: null,
    });
  const starts = w.options.startItems;
  const held = await starts.wait("work", {
    task: "k-sab000",
    agent: "claude-code",
    starter: "r-sess00",
    root: "k-tap000",
    reason: "held",
  });
  const started = await starts.flag(
    "work",
    "k-sab000",
    "claude-code",
    "r-sess00",
    "k-tap000",
    "r-sess01",
  );
  await starts.wait("work", {
    task: "k-tap000",
    agent: "codex",
    starter: "person",
    root: "k-tap000",
    reason: "no-runner",
  });
  return { w, held, started };
}
async function waiting(w: Awaited<ReturnType<typeof world>>) {
  const answer = (await (await w.asPerson("waiting-across")).json()) as {
    result: { kind: string; item?: string }[];
  };
  const items = answer.result;
  return items.filter((i) => i.kind === "start" || i.kind === "started");
}

test("waiting_across_answers_start_items_written_through_the_port_for_their_person", async () => {
  const { w, held, started } = await seeded();
  expect(await waiting(w)).toMatchObject([
    {
      project: "work",
      kind: "start",
      item: held,
      agent: "claude-code",
      starter: "r-sess00",
      root: "k-tap000",
      reason: "held",
      task: { id: "k-sab000", title: "Draw the page", step: "sketch" },
      answers: [
        { operation: "start-accept", fields: { project: "work", item: held } },
        { operation: "start-dismiss", fields: { project: "work", item: held } },
      ],
    },
    { project: "work", kind: "start", starter: "person", by: "ada", reason: "no-runner" },
    {
      project: "work",
      kind: "started",
      item: started,
      session: "r-sess01",
      answers: [{ operation: "start-confirm", fields: { project: "work", item: started } }],
    },
  ]);
  await w.database.close();
});
test.each([
  ["start-dismiss", "held"],
  ["start-confirm", "started"],
] as const)("%s_closes_its_item_once_and_it_leaves_the_list", async (op, which) => {
  const seed = await seeded();
  const { w } = seed;
  const item = seed[which];
  const first = await w.asPerson(op, { project: "work", item });
  expect(first.status).toBe(200);
  expect((await waiting(w)).map((i) => i.item)).not.toContain(item);
  const again = await w.asPerson(op, { project: "work", item });
  expect(again.status).toBe(404);
  expect(await again.json()).toEqual({
    error: { kind: "not-found", message: `no open start item ${item} in project work` },
  });
  await w.database.close();
});
test.each(["start-dismiss", "start-confirm"] as const)(
  "%s_refuses_an_agent_token_and_another_origin",
  async (op) => {
    const { w, held, started } = await seeded();
    const body = { project: "work", item: op === "start-dismiss" ? held : started };
    const asAgent = await w.fetch(w.request(op, body));
    expect(asAgent.status).toBe(403);
    expect(await asAgent.json()).toEqual({
      error: { kind: "forbidden", message: `only the signed-in person may ${op}` },
    });
    await w.asPerson("projects");
    const request = w.request(op, body, null);
    request.headers.set("Cookie", SESSION_COOKIE);
    request.headers.set("Origin", "https://other.test");
    expect((await w.fetch(request)).status).toBe(403);
    expect(await w.options.startItems.open("work")).toHaveLength(3);
    await w.database.close();
  },
);
test.each([
  [{ project: "work" }, 400],
  [{ project: "work", item: 7 }, 400],
  [{ project: "work", item: "1", extra: true }, 400],
  [{ project: "nosuch", item: "1" }, 404],
] as const)("start_dismiss_refuses_%j", async (body, status) => {
  const { w } = await seeded();
  expect((await w.asPerson("start-dismiss", body)).status).toBe(status);
  expect(await w.options.startItems.open("work")).toHaveLength(3);
  await w.database.close();
});
test("a_start_item_stays_listed_and_answerable_after_an_agent_unassigns_its_task", async () => {
  const { w, started } = await seeded();
  const unassign = await w.fetch(
    w.request("task-assign", { project: "work", id: "k-sab000", assignee: null }),
  );
  expect(unassign.status).toBe(200);
  expect((await waiting(w)).map((i) => i.item)).toContain(started);
  expect((await w.asPerson("start-confirm", { project: "work", item: started })).status).toBe(200);
  await w.database.close();
});
test("start_dismiss_refuses_a_project_the_person_is_not_a_member_of", async () => {
  const { w } = await seeded();
  await w.projects.create("elsewhere", "bea");
  await w.options.tasks.change("elsewhere", person("bea"), {
    change: "created",
    id: "k-bea000",
    title: "Theirs",
    text: "",
    kind: "task",
    parent: null,
    assignee: "bea",
    step: "",
    builtFrom: null,
  });
  const item = await w.options.startItems.wait("elsewhere", {
    task: "k-bea000",
    agent: "codex",
    starter: "r-sess00",
    root: "k-bea000",
    reason: "held",
  });
  const response = await w.asPerson("start-dismiss", { project: "elsewhere", item });
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({
    error: { kind: "forbidden", message: "ada is not a member of project elsewhere" },
  });
  expect(await w.options.startItems.open("elsewhere")).toHaveLength(1);
  await w.database.close();
});
