import { describe, expect, test } from "bun:test";
import type { Listed, PlanRead } from "../../shared/planCalls.ts";
import { planningOf } from "../../shared/plans.ts";
import { runOf } from "../../shared/run.ts";
import { listedCall } from "./fixtures.ts";

describe("planning runs", () => {
  test("the current task reports a dependency, the author's go, and a pause", () => {
    const part = "shelf";
    const events: Listed[] = [];
    const add = (id: string, call: PlanRead) => events.push(listedCall(id, call, "person"));
    const run = () => runOf(planningOf(events), part);
    add("garden", { tool: "part", name: "Garden", text: "Plan the garden." });
    add(part, {
      tool: "part",
      name: "Seed shelf",
      text: "List seeds.",
      needs: [{ on: "garden", of: "contract" }],
    });
    add("start", { tool: "part-plan", part, task: "shelf-task" });
    expect(run()?.next).toMatchObject({
      level: "contract",
      state: "held",
      held: [{ on: "garden" }],
    });

    add("garden-contract", {
      tool: "contract",
      of: "garden",
      lines: [{ text: "Show beds.", from: [] }],
    });
    add("garden-proposal", { tool: "propose", operation: "contract", value: "garden" });
    add("garden-go", { tool: "answer", proposal: "garden-proposal", accept: true });
    expect(run()?.next).toMatchObject({ level: "contract", state: "doing" });

    add("shelf-contract", {
      tool: "contract",
      of: part,
      lines: [{ text: "List the seeds.", from: [] }],
    });
    add("shelf-proposal", { tool: "propose", operation: "contract", value: part });
    expect(run()?.next).toMatchObject({
      level: "contract",
      state: "waits",
      proposal: "shelf-proposal",
    });

    add("shelf-go", { tool: "answer", proposal: "shelf-proposal", accept: true });
    add("pause", { tool: "run-pause", part });
    expect(run()).toMatchObject({ paused: true, next: { level: "plan", state: "todo" } });
    add("resume", { tool: "run-resume", part });
    expect(run()?.next).toMatchObject({ level: "plan", state: "doing" });
  });
});
