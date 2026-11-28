import { expect, test } from "bun:test";
import { actorText, agent, LODGE, person, type Writer } from "#app";
import type { TaskChange } from "#core";
import { SqliteTasks, writeTaskChange } from "#store";
import { events, setup, tasksOf } from "./support.ts";

const PLAN = {
  change: "created",
  id: "k-plan00",
  title: "Build the page",
  text: "",
  kind: "plan",
  parent: null,
  assignee: null,
  step: "",
  builtFrom: null,
} as const satisfies TaskChange;
const BRANCH = { change: "branch", id: "k-plan00", branch: "lodge/k-plan00" } as const;
async function seeded() {
  const context = await setup();
  await tasksOf(context.database, context.clock).change("storage", person("author"), PLAN);
  return context;
}
async function write(
  context: Awaited<ReturnType<typeof seeded>>,
  writer: Writer,
  change: TaskChange,
  relayed = false,
) {
  return context.database.db
    .transaction()
    .execute((tx) => writeTaskChange(tx, "storage", writer, change, context.clock, relayed));
}

test("lodge_names_a_branch_as_server_and_leaves_the_head_alone", async () => {
  const context = await seeded();
  const head = () => context.database.db.selectFrom("heads").select("rev").executeTakeFirst();
  const before = await head();
  expect((await write(context, LODGE, BRANCH)).branch).toBe("lodge/k-plan00");
  expect(await head()).toEqual(before);
  const last = (await events(context.database)).at(-1);
  expect([last?.kind, last?.actor]).toEqual(["task-branch", "server"]);
  expect(actorText(LODGE)).toBe("server");
});
test("an_agent_names_no_branch_relayed_or_not", async () => {
  const context = await seeded();
  await expect(write(context, agent("builder"), BRANCH)).rejects.toThrow("only a person or lodge");
  await expect(write(context, agent("builder"), BRANCH, true)).rejects.toThrow(
    "only a person or lodge",
  );
});
test("a_relayed_reopen_is_written_and_an_agents_own_is_refused", async () => {
  const context = await seeded();
  await write(context, person("author"), { change: "done", id: "k-plan00" });
  const reopen = {
    change: "reopened",
    id: "k-plan00",
    reason: "the review found a gap",
    where: "chat",
    when: null,
  } as const;
  await expect(write(context, agent("builder"), reopen)).rejects.toThrow("only a person");
  expect((await write(context, agent("builder"), reopen, true)).state).toBe("open");
});
test("a_task_stored_before_branches_reads_no_branch", async () => {
  const context = await seeded();
  const row = await context.database.db
    .selectFrom("tasks")
    .select("body")
    .executeTakeFirstOrThrow();
  const { branch: _branch, ...old } = JSON.parse(new TextDecoder().decode(row.body));
  await context.database.db
    .updateTable("tasks")
    .set({ body: new TextEncoder().encode(JSON.stringify(old)) })
    .execute();
  const [task] = await tasksOf(context.database, context.clock).tasks("storage");
  expect(task?.branch).toBeNull();
  expect((await write(context, LODGE, BRANCH)).branch).toBe("lodge/k-plan00");
});
test("the_after_hook_runs_in_the_change_transaction_and_its_failure_writes_nothing", async () => {
  const context = await setup();
  const seen: string[] = [];
  const tasks = new SqliteTasks(
    context.database,
    context.clock,
    async () => false,
    async (tx, project, writer, change, task) => {
      const row = await tx
        .selectFrom("tasks")
        .select("id")
        .where("id", "=", task.id)
        .executeTakeFirst();
      seen.push(`${project} ${actorText(writer)} ${change.change} ${row?.id}`);
      if (task.title === "Refused") throw new Error("the hook refused");
    },
  );
  await tasks.change("storage", person("author"), PLAN);
  expect(seen).toEqual(["storage author created k-plan00"]);
  const before = (await events(context.database)).length;
  await expect(
    tasks.change("storage", person("author"), { ...PLAN, id: "k-plan01", title: "Refused" }),
  ).rejects.toThrow("the hook refused");
  expect(await events(context.database)).toHaveLength(before);
  expect((await tasks.tasks("storage")).map((t) => t.id)).toEqual(["k-plan00"]);
});
