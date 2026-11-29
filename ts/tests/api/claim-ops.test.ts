import { expect, test } from "bun:test";
import { handler } from "#api";
import { movesApi } from "./moves-world.ts";

test("task_check_is_available_to_people_and_agents_and_keeps_argument_checks", async () => {
  const w = await movesApi();
  const fetch = handler(w.options);
  for (const person of [false, true]) {
    expect(await w.call("task-check", { id: "k-ch1d00" }, person, fetch)).toMatchObject({
      result: { checks: [], settled: "stay" },
    });
    expect(await w.call("task-check", { id: "k-absent" }, person, fetch)).toMatchObject({
      error: { kind: "not-found" },
    });
    expect(await w.call("task-check", { id: 3 }, person, fetch)).toMatchObject({
      error: { kind: "usage" },
    });
    expect(
      await w.call("task-check", { id: "k-ch1d00", extra: true }, person, fetch),
    ).toMatchObject({ error: { kind: "usage" } });
  }
});
