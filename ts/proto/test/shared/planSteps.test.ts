import { describe, expect, test } from "bun:test";
import type { Listed, PlanRead } from "../../shared/planCalls.ts";
import { stepsOfEvents } from "../../shared/planSteps.ts";
import { listedCall } from "./fixtures.ts";

const part = "shelf";
const row = {
  tool: "step",
  part,
  name: "List seeds",
  text: "Show the seeds.",
  shows: "Seeds appear.",
} as const;

// A made-up plan's thread, event by event; each helper answers the id the event got.
function thread() {
  const events: Listed[] = [];
  const id = () => `e-${events.length}`;
  const call = (c: PlanRead | Record<string, unknown>, by: Listed["by"] = "session") => {
    const made = id();
    events.push({ ...listedCall(made, c as { tool: string }, by), thread: part });
    return made;
  };
  const message = (by: Listed["by"], step?: string) => {
    const made = id();
    events.push({
      id: made,
      at: "2026-01-01",
      by,
      kind: "message",
      thread: part,
      ...(step ? { step } : {}),
    });
    return made;
  };
  const approve = (operation: "contract" | "plan" | "shape") => {
    const proposal = call({ tool: "propose", operation, value: part });
    const answer = call({ tool: "answer", proposal, accept: true }, "person");
    return { proposal, answer };
  };
  events.push(listedCall("p", { tool: "part", name: "Seed shelf", text: "Keep seeds." }));
  events.push(listedCall("pp", { tool: "part-plan", part, task: "t" }));
  return { events, call, message, approve };
}

describe("stepsOfEvents", () => {
  test("each event of a plan's thread belongs to the step that was current, through all three", () => {
    const log = thread();
    const first = log.message("person");
    const askContract = log.call({
      tool: "talk-say",
      of: part,
      task: "contract",
      text: "Q",
      toAsk: [],
    });
    log.call({ tool: "contract", of: part, lines: [{ text: "Show.", from: [] }] });
    const contract = log.approve("contract");
    const afterContract = log.message("person");
    log.call({ ...row });
    const steps = log.approve("plan");
    const askShape = log.call({ tool: "talk-say", of: part, task: "shape", text: "Q", toAsk: [] });
    const afterSteps = log.message("session");
    log.call({
      tool: "shape",
      of: part,
      files: [{ path: "a.ts", state: "new", things: [{ name: "f", text: "t", step: "list" }] }],
    });
    const shape = log.approve("shape");
    const last = log.message("person");
    const by = stepsOfEvents(log.events, part).of;
    expect(by.get(first)).toBe("contract");
    expect(by.get(askContract)).toBe("contract");
    expect(by.get(contract.proposal)).toBe("contract");
    expect(by.get(contract.answer)).toBe("contract");
    expect(by.get(afterContract)).toBe("plan");
    expect(by.get(askShape)).toBe("shape");
    expect(by.get(steps.proposal)).toBe("plan");
    expect(by.get(steps.answer)).toBe("plan");
    expect(by.get(afterSteps)).toBe("shape");
    expect(by.get(shape.answer)).toBe("shape");
    expect(by.get(last)).toBe("shape");
  });

  test("a taken-back event still has the step it happened in", () => {
    const log = thread();
    log.approve("contract");
    const said = log.message("person");
    log.call({
      tool: "take-back",
      what: "message",
      plan: part,
      text: "",
      also: [],
      events: [said],
      branches: [],
      keep: false,
    });
    const after = log.message("person");
    const by = stepsOfEvents(log.events, part).of;
    expect(by.get(said)).toBe("plan");
    expect(by.get(after)).toBe("plan");
  });

  test("a message the author wrote in a step's chat stays in that step, with the session's reply", () => {
    const log = thread();
    log.approve("contract");
    const said = log.message("person", "contract");
    const reply = log.message("session");
    const plain = log.message("person");
    const steps = stepsOfEvents(log.events, part);
    expect(steps.of.get(said)).toBe("contract");
    expect(steps.of.get(reply)).toBe("contract");
    expect(steps.of.get(plain)).toBe("plan");
    expect(steps.turn).toBe("plan");
  });

  test("the next turn runs in the step the last person event was in", () => {
    const log = thread();
    expect(stepsOfEvents(log.events, part).turn).toBe("contract");
    log.approve("contract");
    expect(stepsOfEvents(log.events, part).turn).toBe("plan");
    log.message("person", "contract");
    expect(stepsOfEvents(log.events, part).turn).toBe("contract");
  });

  test("events of other threads have no step", () => {
    const log = thread();
    const by = stepsOfEvents(log.events, part).of;
    expect(by.has("p")).toBe(false);
  });

  test("a thread of a few thousand events takes under 100 ms", () => {
    const log = thread();
    log.approve("contract");
    const id = log.call({ ...row });
    for (let at = 0; at < 3000; at++) {
      log.call({ tool: "step-edit", step: id, text: `Show the seeds, take ${at}.` });
      if (at % 10 === 0) log.message("person");
    }
    log.approve("plan");
    const started = performance.now();
    const steps = stepsOfEvents(log.events, part);
    expect(performance.now() - started).toBeLessThan(100);
    expect(steps.turn).toBe("shape");
  });

  test("an answer to a point asked in the contract chat stays in the contract chat after the approval", () => {
    const log = thread();
    const asked = log.call({ tool: "open-point", text: "Which colour?" });
    log.approve("contract");
    const answered = log.call(
      { tool: "respond", answers: [{ point: asked, text: "Blue" }] },
      "person",
    );
    const steps = stepsOfEvents(log.events, part);
    expect(steps.of.get(asked)).toBe("contract");
    expect(steps.of.get(answered)).toBe("contract");
    expect(steps.turn).toBe("contract");
  });

  test("taking back the approval itself returns the plan to the contract", () => {
    const log = thread();
    const { answer } = log.approve("contract");
    const between = log.message("person");
    log.call({
      tool: "take-back",
      what: "message",
      plan: part,
      text: "",
      also: [],
      events: [answer],
      branches: [],
      keep: false,
    });
    const after = log.message("person");
    const steps = stepsOfEvents(log.events, part);
    expect(steps.of.get(between)).toBe("plan");
    expect(steps.of.get(answer)).toBe("contract");
    expect(steps.of.get(after)).toBe("contract");
    expect(steps.turn).toBe("contract");
  });

  test("a proposal the author refuses leaves the plan in its step", () => {
    const log = thread();
    const proposal = log.call({ tool: "propose", operation: "contract", value: part });
    const refusal = log.call({ tool: "answer", proposal, accept: false }, "person");
    const after = log.message("person");
    const steps = stepsOfEvents(log.events, part);
    expect(steps.of.get(refusal)).toBe("contract");
    expect(steps.of.get(after)).toBe("contract");
    expect(steps.turn).toBe("contract");
  });

  test("a proposal the session withdraws leaves the plan in its step", () => {
    const log = thread();
    const proposal = log.call({ tool: "propose", operation: "contract", value: part });
    log.call({ tool: "retract", proposal });
    const after = log.message("person");
    const steps = stepsOfEvents(log.events, part);
    expect(steps.of.get(after)).toBe("contract");
    expect(steps.turn).toBe("contract");
  });

  test("a change to the approved contract returns the plan to the contract", () => {
    const log = thread();
    log.call({ tool: "contract", of: part, lines: [{ text: "Show.", from: [] }] });
    const proposal = log.call({ tool: "propose", operation: "contract", value: part });
    log.call({ tool: "answer", proposal, accept: true }, "person");
    const approved = log.message("person");
    log.call({ tool: "contract", of: part, lines: [{ text: "Show more.", from: [] }] });
    const changed = log.message("person");
    const steps = stepsOfEvents(log.events, part);
    expect(steps.of.get(approved)).toBe("plan");
    expect(steps.of.get(changed)).toBe("contract");
    expect(steps.turn).toBe("contract");
  });
});
