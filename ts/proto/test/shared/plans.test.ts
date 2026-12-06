import { describe, expect, test } from "bun:test";
import type { Listed, PlanRead } from "../../shared/planCalls.ts";
import { planningOf, planOn, readySteps, ringWith } from "../../shared/plans.ts";
import { listedCall } from "./fixtures.ts";

const part = "shelf";
const row = {
  tool: "step",
  part,
  name: "List seeds",
  text: "Show the seeds.",
  shows: "Seeds appear.",
} as const;

function chat() {
  const events: Listed[] = [];
  const add = (call: PlanRead, id = `event-${events.length}`, by: Listed["by"] = "session") => {
    events.push(listedCall(id, call, by));
  };
  const propose = (operation: "contract" | "plan" | "shape", of = part) => {
    const id = `proposal-${events.length}`;
    add({ tool: "propose", operation, value: of }, id);
    return id;
  };
  const yes = (proposal: string, tasks?: Readonly<Record<string, string>>) =>
    add(
      { tool: "answer", proposal, accept: true, ...(tasks ? { tasks } : {}) },
      undefined,
      "person",
    );
  const approve = (operation: "contract" | "plan" | "shape", of = part) =>
    yes(propose(operation, of));
  const contract = (text = "Show the seeds.", of = part) =>
    add({ tool: "contract", of, lines: [{ text, from: [] }] });
  const shape = (path = "src/report.ts", of = part, step = "list") =>
    add({
      tool: "shape",
      of,
      files: [
        { path, state: "new", things: [{ name: "listSeeds", text: "List the seeds.", step }] },
      ],
    });
  const built = (step: string) =>
    add({ tool: "built", step, outcome: "built", text: "Seeds listed.", files: [] });
  const planning = () => planningOf(events);
  const plan = (of = part) => {
    const found = planOn(planning().plans, of);
    if (found === undefined) throw new Error(`no plan on ${of}`);
    return found;
  };
  add({ tool: "part", name: "Seed shelf", text: "Keep a list of seeds." }, part);
  add({ tool: "part-plan", part, task: "shelf-task" });
  contract();
  return { add, approve, built, contract, plan, planning, propose, shape, yes };
}

function ready() {
  const log = chat();
  log.approve("contract");
  log.add(row, "list");
  log.approve("plan");
  log.shape();
  log.approve("shape");
  return log;
}

describe("planning proposals", () => {
  test("a shape answer cannot approve a replacement file", () => {
    const log = ready();
    log.shape("src/index.ts");
    const proposal = log.propose("shape");
    log.shape("src/export.ts");
    expect(log.plan().shape.proposal).toBeNull();
    log.yes(proposal);
    expect(log.plan().shape.state).toBe("written");
    expect(readySteps(log.planning().plans)).toEqual([]);
  });

  test("a contract answer cannot approve a replacement line", () => {
    const log = chat();
    const proposal = log.propose("contract");
    log.contract("Show seeds and bulbs.");
    log.yes(proposal);
    expect(log.plan().contract.state).toBe("written");
  });

  test.each(["add", "edit", "drop"] as const)(
    "a plan answer cannot approve rows after a row change (%s)",
    (change) => {
      const log = chat();
      log.approve("contract");
      log.add(row, "list");
      log.add({ ...row, name: "Sort seeds" }, "sort");
      const proposal = log.propose("plan");
      if (change === "add") log.add({ ...row, name: "Label seeds" }, "label");
      if (change === "edit")
        log.add({ tool: "step-edit", step: "list", text: "Group the seeds by season." });
      if (change === "drop") log.add({ tool: "step-drop", step: "sort" });
      log.yes(proposal, { list: "list-task", sort: "sort-task", label: "label-task" });
      expect(log.plan().steps.map((step) => [step.state, step.task])).toEqual(
        log.plan().steps.map(() => ["draft", null]),
      );
    },
  );
});

describe("building plans", () => {
  test("a rewritten contract holds builds until rows and shape have fresh approvals", () => {
    const log = ready();
    expect(readySteps(log.planning().plans).map((step) => step.id)).toEqual(["list"]);
    log.contract("Show seeds and bulbs.");
    expect(readySteps(log.planning().plans)).toEqual([]);
    log.approve("contract");
    expect(readySteps(log.planning().plans)).toEqual([]);
    log.approve("plan");
    expect(readySteps(log.planning().plans)).toEqual([]);
    log.approve("shape");
    expect(readySteps(log.planning().plans).map((step) => step.id)).toEqual(["list"]);
  });

  test.each(["part", "subpart"] as const)(
    "a draft keeps its %s unfinished and holds dependent builds",
    (kind) => {
      const log = ready();
      let of = part;
      let under: string | undefined;
      if (kind === "subpart") {
        of = "sort";
        under = of;
        log.add({ ...row, sub: true, name: "Sort seeds", shows: "" }, of);
        log.contract("Seeds have an order.", of);
        log.approve("plan");
        log.approve("contract", of);
        log.add({ ...row, under }, "first");
        log.approve("plan", of);
        log.shape("src/sort.ts", of, "first");
        log.approve("shape", of);
        log.built("list");
      }
      const first = under ? "first" : "list";
      log.add({ tool: "build", step: first });
      log.add({ ...row, ...(under ? { under } : {}), name: "Label seeds" }, "label");
      log.built(first);
      expect(log.plan(of).state).toBe("building");
      expect(log.plan().state).toBe("building");

      log.add(
        {
          tool: "part",
          name: "Garden plan",
          text: "Plan the garden.",
          needs: [{ on: of, of: "built" }],
        },
        "garden",
      );
      expect(
        log
          .planning()
          .holds("garden")
          .build.map((hold) => hold.on),
      ).toEqual([of]);
      log.add({ tool: "step-drop", step: "label" });
      expect(log.plan(of).state).toBe("built");
      expect(log.planning().holds("garden").build).toEqual([]);
    },
  );
});

describe("dependency validation", () => {
  const onShelf = [{ on: part, of: "built" }] as const;
  test("a new row cannot need its own part built", () => {
    const log = chat();
    expect(ringWith(log.planning(), "new-row", onShelf, part)).toBe(true);
  });

  test("editing a subpart cannot give its child a built dependency on itself", () => {
    const log = ready();
    log.add({ ...row, sub: true, shows: "" }, "sort");
    log.approve("plan");
    log.add({ ...row, under: "sort" }, "order");
    expect(ringWith(log.planning(), "sort", [{ on: "order", of: "built" }])).toBe(true);
  });

  test("editing a nested row cannot make it wait for its enclosing part to finish", () => {
    const log = ready();
    log.add({ ...row, sub: true, name: "Sort seeds", shows: "" }, "sort");
    log.approve("plan");
    log.add({ ...row, under: "sort" }, "order");
    expect(ringWith(log.planning(), "order", onShelf)).toBe(true);
    expect(ringWith(log.planning(), "order", [{ on: "sort", of: "built-first" }])).toBe(true);
    expect(ringWith(log.planning(), "order", [{ on: part, of: "contract" }])).toBe(false);
  });
});

describe("planning history", () => {
  test("a fresh plan proposal attaches the task to its row", () => {
    const log = chat();
    log.approve("contract");
    log.add(row, "list");
    const proposal = log.propose("plan");
    expect(log.planning().currentProposal(proposal)).toBe(true);
    log.yes(proposal, { list: "list-task" });
    expect(log.plan().steps[0]).toMatchObject({ task: "list-task", state: "waits" });
  });

  test("an earlier round keeps its built steps while the next round starts with a fresh contract go", () => {
    const log = ready();
    log.built("list");
    for (const need of ["built", "built-first"] as const)
      log.add(
        { tool: "part", name: "Garden", text: "Plan the garden.", needs: [{ on: part, of: need }] },
        need,
      );
    log.add({ tool: "part-again", part, text: "Show bulbs too." });
    for (const need of ["built", "built-first"] as const)
      expect(log.planning().holds(need)).toMatchObject({ plan: [], build: [] });
    expect(log.plan()).toMatchObject({
      round: 2,
      state: "planning",
      steps: [],
      earlier: [{ round: 1, steps: [{ id: "list", state: "built" }] }],
      contract: { state: "written", since: "round" },
    });
    log.approve("contract");
    log.add({ ...row, name: "List bulbs" }, "bulbs");
    expect(log.plan()).toMatchObject({ state: "planning", steps: [{ state: "draft" }] });
    for (const need of ["built", "built-first"] as const)
      expect(log.planning().holds(need)).toMatchObject({ plan: [], build: [] });
  });

  test("a part's waits override the project waits and a look holds completion", () => {
    const log = ready();
    log.add({ tool: "waits", levels: ["contract"] });
    log.add({ tool: "waits", part, levels: ["step"] });
    log.add({ tool: "build", step: "list" });
    log.built("list");
    expect(log.plan().steps[0]?.state).toBe("look");
    expect(log.plan().state).toBe("building");
    log.add({ tool: "step-ok", step: "list" });
    expect(log.plan().state).toBe("built");
  });

  test("a parent contract rewrite holds a child build and keeps the accepted subplan visible", () => {
    const log = ready();
    log.add({ ...row, sub: true, shows: "" }, "sort");
    log.contract("Seeds have an order.", "sort");
    log.approve("plan");
    log.approve("contract", "sort");
    log.add({ ...row, under: "sort" }, "order");
    log.approve("plan", "sort");
    log.shape("src/sort.ts", "sort", "order");
    log.approve("shape", "sort");
    expect(log.plan("sort").steps[0]?.state).toBe("ready");
    log.contract("Show seeds and bulbs.");
    expect(log.plan("sort")?.steps[0]?.state).toBe("waits");
    expect(readySteps(log.planning().plans)).toEqual([]);
  });

  test("a rewritten contract stops new builds without hiding a running step", () => {
    const log = ready();
    log.add({ tool: "build", step: "list" });
    log.contract("Show seeds and bulbs.");
    expect(log.plan().steps[0]?.state).toBe("building");
    log.add({ tool: "build-stop", step: "list" });
    expect(log.plan().steps[0]?.state).toBe("draft");
  });
});
