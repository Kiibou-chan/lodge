import { expect, test } from "bun:test";
import { agent, type HeldAct } from "#app";
import { click, page } from "./page-dom.ts";
import { runnerWorld } from "./runner-world.ts";

async function seeded(state: "open" | "flagged") {
  const w = await runnerWorld();
  const store = w.options.projects.storeFor("work", agent("builder"));
  const act: HeldAct = {
    kind: "act",
    project: "work",
    act: "go",
    person: "ada",
    by: "agent builder",
    task: w.task,
    words: "Go on with the review.",
    where: "chat",
    when: null,
    payload: { to: "review" },
  };
  const seq = await store.hold(act);
  if (state === "flagged")
    await store.mark(
      {
        seq,
        event: "act-applied",
        from: "open",
        by: "agent",
        effect: { before: "build", after: "review" },
      },
      null,
    );
  return { w, seq };
}

test("page_draws_an_open_act_with_its_agent_and_her_words", async () => {
  const { w, seq } = await seeded("open");
  const { byId } = await page(w);
  const lines = byId("held").lines();
  expect(lines).toContain(`act ${seq}`);
  expect(lines).toContain("By: agent builder");
  expect(lines).toContain("Words: Go on with the review.");
  expect(lines).toContain('After: {"to":"review"}');
  expect(lines).toContain("Approve");
  expect(lines).toContain("Decline");
});
test("page_confirms_a_flagged_act_and_offers_no_reverse_once_it_is_not_reversible", async () => {
  const { w } = await seeded("flagged");
  const { byId, sent } = await page(w);
  const held = byId("held");
  expect(held.lines()).toContain("Status: done and not yet confirmed");
  expect(held.lines()).toContain('Before: "build"');
  expect(held.lines()).toContain("No longer reversible: nothing handles this act yet");
  expect(held.find("Reverse")).toBeUndefined();
  expect(held.find("Approve")).toBeUndefined();
  await click(held, "Confirm");
  expect(byId("status").textContent).toBe("");
  expect(sent.map(([op]) => op)).toContain("approve");
  expect(held.lines()).toContain("Confirmed");
});
test("page_offers_reverse_on_a_flagged_act_that_can_be_reversed", async () => {
  const { w } = await seeded("flagged");
  const call = async (op: string, body: unknown) => {
    const response = await w.call(op, body);
    if (op !== "held") return response;
    const answer = (await response.json()) as { result: Record<string, unknown>[] };
    return Response.json({ result: answer.result.map((h) => ({ ...h, reversible: null })) });
  };
  const { byId } = await page({ ...w, call });
  const held = byId("held");
  expect(held.lines()).toContain("Confirm");
  expect(held.lines()).toContain("Reverse");
  expect(held.lines()).toContain("Reason for reversing ");
});
