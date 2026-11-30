import { expect, test } from "bun:test";
import { person } from "#app";
import { moveOf } from "../store/workflow-support.ts";
import { startServer, TASK } from "./move-starts-support.ts";

test("held_project_starts_wait_for_acceptance_even_with_a_lodge_step", async () => {
  const w = await startServer();
  await w.connect();
  await w.runners.starts.set("work", "held", person("ada"));
  await w.move();
  expect(w.received).toHaveLength(0);
  const [item] = await w.options.startItems.open("work");
  expect(item).toMatchObject({ starter: "lodge", reason: "held", task: TASK });
  expect(
    await w.call("start-accept", { item: item?.id, seen: Number.MAX_SAFE_INTEGER }),
  ).toMatchObject({ result: { kind: "started" } });
  expect(w.received).toHaveLength(1);
  await w.database.close();
});

for (const act of ["go", "send-back"] as const)
  test(`a_relayed_${act}_remains_reversible_and_starts_only_on_confirm`, async () => {
    const w = await startServer();
    await w.connect();
    const from = act === "go" ? "build" : "fix";
    if (act === "send-back")
      await w.workflow.positions.move(
        "work",
        person("ada"),
        moveOf(TASK, "build", "fix"),
        null,
        null,
      );
    const relay = () =>
      w.call(
        "relay",
        {
          act,
          task: TASK,
          person: "ada",
          words: "Proceed",
          where: "chat",
          when: null,
          payload: {
            task: TASK,
            ...(act === "send-back" ? { target: "review", reason: "Recheck" } : {}),
          },
        },
        false,
      );
    const first = await relay();
    expect(first).toMatchObject({ result: { state: "flagged" } });
    expect(w.received).toHaveLength(0);
    expect(await w.options.startItems.open("work")).toEqual([]);
    expect(await w.call("decline", { seq: first.result.seq, reason: "Wait" })).not.toHaveProperty(
      "error",
    );
    expect(await w.options.workflow?.positions.of("work", TASK)).toMatchObject({ step: from });
    const second = await relay();
    expect(await w.call("approve", { seq: second.result.seq })).toMatchObject({
      result: { state: "approved" },
    });
    expect(w.received).toHaveLength(1);
    expect(w.received[0]).toMatchObject({ starter: "lodge", task: TASK });
    await w.call("approve", { seq: second.result.seq });
    expect(w.received).toHaveLength(1);
    await w.database.close();
  });
