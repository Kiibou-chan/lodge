import { describe, expect, test } from "bun:test";
import type { Listed, PlanRead } from "../../shared/planCalls.ts";
import { questionsOf, sortedQuestions } from "../../shared/questions.ts";
import { listedCall } from "./fixtures.ts";

describe("detail questions", () => {
  test("confirmation fixes ownership and an overturned decision goes to the author", () => {
    const of = "shelf";
    const events: Listed[] = [];
    const add = (id: string, call: PlanRead) => events.push(listedCall(id, call));
    const picked = { text: "Sort by season.", why: "Seeds are planted by season." };
    const ways = [picked];
    add("order", { tool: "question", of, area: "data", text: "Which order?", ways, pick: 0 });
    add("labels", { tool: "question", of, area: "split", text: "Which labels?", ways, pick: 0 });
    add("ready", { tool: "questions-ready", of });
    expect(questionsOf(events, of).stage).toBe("sorting");
    add("confirm", { tool: "questions-confirm", of, hers: ["labels"], sessions: ["order"] });
    const confirmed = questionsOf(events, of);
    expect(confirmed.stage).toBe("deciding");
    expect(sortedQuestions(confirmed.questions, ["data", "split"]).map((q) => q.id)).toEqual([
      "labels",
      "order",
    ]);
    add("decision", { tool: "decide", of, level: "contract", question: "order", ...picked });
    expect(questionsOf(events, of).questions[0]).toMatchObject({
      decision: "decision",
      by: "session",
    });
    add("overturn", { tool: "overturn", decision: "decision" });
    expect(questionsOf(events, of).questions[0]).toMatchObject({ decision: null, by: "author" });
  });
});
