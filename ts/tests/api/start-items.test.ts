import { expect, test } from "bun:test";
import { person } from "#app";
import { SESSION_COOKIE, world } from "./world.ts";

async function seeded() {
  const w = await world();
  for (const [id, assignee] of [
    ["k-tap000", "ada"],
    ["k-sub000", "ada"],
    ["k-free00", null],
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
    task: "k-sub000",
    agent: "claude-code",
    starter: "r-sess00",
    root: "k-tap000",
    reason: "held",
  });
  const started = await starts.flag(
    "work",
    "k-sub000",
    "claude-code",
    "r-sess00",
    "k-tap000",
    "r-sess01",
  );
  await starts.wait("work", {
    task: "k-free00",
    agent: "codex",
    starter: "person",
    root: "k-free00",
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

test("waiting_across_answers_start_items_written_through_the_port_for_the_assignee", async () => {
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
      task: { id: "k-sub000", title: "Draw the page", step: "sketch" },
      answers: [{ operation: "start-dismiss", fields: { project: "work", item: held } }],
    },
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
test.each([
  ["start-dismiss", "started"],
  ["start-confirm", "held"],
] as const)("%s_refuses_the_other_kind_of_item", async (op, which) => {
  const seed = await seeded();
  const response = await seed.w.asPerson(op, { project: "work", item: seed[which] });
  expect(response.status).toBe(409);
  expect(await seed.w.options.startItems.open("work")).toHaveLength(3);
  await seed.w.database.close();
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
