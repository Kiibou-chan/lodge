import { expect, test } from "bun:test";
import { handler } from "#api";
import { Conflict, person } from "#app";
import { workflowOf } from "../store/workflow-support.ts";
import { movesApi } from "./moves-world.ts";

test("a_persons_go_settles_the_parent_and_an_agents_direct_go_is_refused", async () => {
  const w = await movesApi();
  expect(await w.call("go", { task: "k-ch1d00" })).toMatchObject({ error: { kind: "forbidden" } });
  expect(await w.call("go", { task: "k-ch1d00" }, true)).toMatchObject({
    result: { position: { step: "done" }, settled: "moved" },
  });
  expect((await w.workflow.positions.of("work", "k-parent"))?.step).toBe("sign");
});
test("an_at_once_go_settles_the_parent_on_the_agents_unconfirmed_move", async () => {
  const w = await movesApi();
  expect(await w.relay()).toMatchObject({ result: { state: "flagged", settled: "moved" } });
  expect((await w.workflow.positions.moves("work", "k-parent")).at(-1)).toMatchObject({
    to: "sign",
    basis: "reported",
  });
  expect((await w.workflow.positions.moves("work", "k-ch1d00")).at(-1)?.by).toBe("agent");
});
test("a_held_go_settles_the_parent_after_approval", async () => {
  const w = await movesApi();
  await w.call("rules-set", { rules: { go: "hold" } }, true);
  const held = await w.relay();
  expect(held).toMatchObject({ result: { state: "open" } });
  expect((await w.workflow.positions.of("work", "k-parent"))?.step).toBe("children");
  expect(await w.call("approve", { seq: held.result.seq }, true)).toMatchObject({
    result: { state: "approved", settled: "moved" },
  });
  expect((await w.workflow.positions.moves("work", "k-parent")).at(-1)?.basis).toBe("go");
});
test("a_review_upload_settles_the_child_and_its_parent", async () => {
  const w = await movesApi();
  const flow = workflowOf("task", ["finish"]);
  await w.workflow.workflows.set(
    "work",
    person("ada"),
    "reviews",
    {
      ...flow,
      steps: flow.steps.map((s) => ({ ...s, movesOn: { kind: "findings", above: "minor" } })),
    },
    {},
    null,
  );
  const answer = await w.call(
    "artefact-add",
    {
      task: "k-ch1d00",
      name: "review.md",
      kind: "review",
      bytes: Buffer.from("No findings.").toString("base64"),
    },
    true,
  );
  expect(answer).toMatchObject({ result: { settled: "moved", review: { findings: [] } } });
  expect((await w.workflow.positions.of("work", "k-parent"))?.step).toBe("sign");
});
test("a_parent_settling_conflict_reaches_the_api_answer_and_the_childs_move_stands", async () => {
  const w = await movesApi();
  const p = w.workflow.positions;
  let conflicts = 0;
  const positions = {
    of: p.of.bind(p),
    all: p.all.bind(p),
    moves: p.moves.bind(p),
    restore: p.restore.bind(p),
    move: async (...args: Parameters<typeof p.move>) => {
      if (args[2].task === "k-parent") {
        conflicts++;
        throw new Conflict("parent moved");
      }
      return p.move(...args);
    },
  };
  const fetch = handler({ ...w.options, workflow: { ...w.workflow, positions } });
  expect(await w.call("go", { task: "k-ch1d00" }, true, fetch)).toMatchObject({
    result: { position: { step: "done" }, settled: "conflict" },
  });
  expect(conflicts).toBe(2);
  expect((await p.of("work", "k-parent"))?.step).toBe("children");
});
test("a_relay_refuses_a_payload_task_that_differs_from_its_envelope", async () => {
  const w = await movesApi();
  expect(
    await w.call("relay", {
      act: "go",
      task: "k-parent",
      person: "ada",
      words: "Go ahead",
      where: "chat",
      payload: { task: "k-ch1d00" },
    }),
  ).toMatchObject({ result: { seq: null, problems: ["payload task must match the relay task"] } });
  expect(await w.projects.storeFor("work", person("ada")).held()).toEqual([]);
});
