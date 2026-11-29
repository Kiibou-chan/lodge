import { expect, test } from "bun:test";
import { handler } from "#api";
import { person } from "#app";
import { workflowOf } from "../store/workflow-support.ts";
import { movesApi } from "./moves-world.ts";
import { SESSION_COOKIE } from "./world.ts";

async function world() {
  const w = await movesApi();
  const fetch = handler(w.options);
  const waiting = async () => {
    const response = await fetch(
      new Request("https://lodge.test/api/v1/waiting-across", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: SESSION_COOKIE,
          Origin: "https://lodge.test",
        },
        body: "{}",
      }),
    );
    expect(response.status).toBe(200);
    return (await response.text().then(JSON.parse)).result as {
      kind: string;
      task: { id: string; step: string };
      basis: string | null;
      by: string;
      relayed: number | null;
      answers: unknown[];
    }[];
  };
  return { ...w, waiting };
}
test("waiting_step_answers_move_the_task_and_reading_leaves_the_head_alone", async () => {
  const w = await world();
  try {
    const head = () =>
      w.database.db
        .selectFrom("heads")
        .select("rev")
        .where("project", "=", "work")
        .executeTakeFirstOrThrow();
    const before = await head();
    expect((await w.waiting()).map((i) => [i.kind, i.task.step])).toEqual([["go", "finish"]]);
    expect(await head()).toEqual(before);
    expect((await w.call("go", { task: "k-ch1d00" }, true)).error).toBeUndefined();
    expect((await w.waiting()).map((i) => [i.kind, i.task.step])).toEqual([["go", "sign"]]);
  } finally {
    await w.database.close();
  }
});
test("a_relayed_move_keeps_its_agent_and_effective_basis_in_the_waiting_item", async () => {
  const w = await world();
  try {
    const flow = workflowOf("task", ["finish", "sign"]);
    await w.workflow.workflows.set(
      "work",
      person("ada"),
      "two steps",
      { ...flow, steps: flow.steps.map((s) => ({ ...s, movesOn: { kind: "go" } })) },
      {},
      null,
    );
    const relayed = await w.relay();
    expect(relayed.error).toBeUndefined();
    const read = async () => (await w.waiting()).find((i) => i.task.id === "k-ch1d00");
    expect(await read()).toMatchObject({
      kind: "go",
      basis: "reported",
      by: "agent",
      relayed: relayed.result.seq,
      task: { step: "sign" },
    });
    expect((await w.call("approve", { seq: relayed.result.seq }, true)).error).toBeUndefined();
    expect(await read()).toMatchObject({ kind: "go", basis: "go", by: "agent" });
  } finally {
    await w.database.close();
  }
});
