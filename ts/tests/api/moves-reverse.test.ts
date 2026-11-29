import { expect, test } from "bun:test";
import { handler } from "#api";
import { Conflict, LodgeError, person } from "#app";
import { placeOnCreate } from "#store";
import { created } from "../store/workflow-support.ts";
import { movesApi } from "./moves-world.ts";

async function reopenedChild() {
  const w = await movesApi();
  const change = created("k-ch2d00", "task", "k-parent");
  const task = await w.options.tasks.change("work", person("ada"), change);
  await w.database.db
    .transaction()
    .execute((tx) => placeOnCreate(w.clock)(tx, "work", person("ada"), change, task));
  expect(await w.call("go", { task: "k-ch1d00" }, true)).toMatchObject({
    result: { settled: "stay" },
  });
  const reopened = await w.call("relay", {
    act: "reopen",
    task: "k-ch1d00",
    person: "ada",
    words: "Again",
    where: "chat",
    payload: { task: "k-ch1d00", target: "finish", reason: "Again" },
  });
  expect(reopened).toMatchObject({ result: { state: "flagged" } });
  expect(await w.call("go", { task: "k-ch2d00" }, true)).toMatchObject({
    result: { settled: "stay" },
  });
  return { ...w, seq: reopened.result.seq };
}
test("reversing_a_reopen_settles_the_parent_once_both_children_are_done", async () => {
  const w = await reopenedChild();
  expect(await w.call("decline", { seq: w.seq, reason: "Undo" }, true)).toMatchObject({
    result: null,
  });
  expect((await w.workflow.positions.of("work", "k-ch1d00"))?.step).toBe("done");
  expect((await w.workflow.positions.of("work", "k-ch2d00"))?.step).toBe("done");
  expect((await w.workflow.positions.of("work", "k-parent"))?.step).toBe("sign");
});
test.each(["conflict", "failed"] as const)(
  "reversing_a_reopen_surfaces_parent_settling_%s",
  async (settled) => {
    const w = await reopenedChild();
    const p = w.workflow.positions;
    let attempts = 0;
    const positions = {
      of: p.of.bind(p),
      all: p.all.bind(p),
      moves: p.moves.bind(p),
      restore: p.restore.bind(p),
      move: async (...args: Parameters<typeof p.move>) => {
        if (args[2].task === "k-parent") {
          attempts++;
          throw settled === "conflict"
            ? new Conflict("parent moved")
            : new LodgeError("parent refused");
        }
        return p.move(...args);
      },
    };
    const fetch = handler({ ...w.options, workflow: { ...w.workflow, positions } });
    expect(await w.call("decline", { seq: w.seq, reason: "Undo" }, true, fetch)).toMatchObject({
      result: { settled },
    });
    expect(attempts).toBe(settled === "conflict" ? 2 : 1);
    expect((await p.of("work", "k-ch1d00"))?.step).toBe("done");
    expect((await p.of("work", "k-ch2d00"))?.step).toBe("done");
    expect((await p.of("work", "k-parent"))?.step).toBe("children");
    expect(
      (await w.projects.storeFor("work", person("ada")).actHistory()).find((a) => a.seq === w.seq)
        ?.state,
    ).toBe("reversed");
  },
);
