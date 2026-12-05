import { expect, test } from "bun:test";
import { briefOf } from "../../server/builds/briefs.ts";
import { planningOf } from "../../shared/plans.ts";
import { gardenPlan } from "../shared/garden.ts";

const session = { kind: "call", by: "session" } as const;
const person = { kind: "call", by: "person" } as const;
const deps = {
  statement: async () => "",
  label: () => "Garden",
  pages: { brief: async () => [] },
};

test("the runs of a step say who sent it back and who found it right", () => {
  const { log, sort } = gardenPlan();
  log.put({ ...session, tool: "build-back", step: sort, text: "The top tray." });
  log.put({ ...session, tool: "step-ok", step: sort, why: "The checks pass." });
  log.put({ ...person, tool: "build-back", step: sort, text: "Label it too." });
  const runs = planningOf(log.events)
    .plans.flatMap((plan) => plan.steps)
    .find((each) => each.id === sort)?.runs;
  expect(runs).toMatchObject([
    { kind: "back", by: "session" },
    { kind: "accepted", by: "session", why: "The checks pass." },
    { kind: "back", by: "person" },
  ]);
});

test("the brief says that the coordinator wrote what the coordinator sent back", async () => {
  const { log, sort } = gardenPlan();
  log.put({ ...session, tool: "build-back", step: sort, text: "The top tray." });
  log.put({ ...person, tool: "build-back", step: sort, text: "Label it too." });
  const plans = planningOf(log.events).plans;
  const step = plans.flatMap((plan) => plan.steps).find((each) => each.id === sort);
  if (!step) throw new Error("no step");
  const brief = await briefOf(deps, "garden", plans, step);
  expect(brief).toContain("The coordinator wrote: The top tray.");
  expect(brief).toContain("The author wrote: Label it too.");
});

test("the brief gives each name the step writes its signature, and the signature of each name of another step that it uses", async () => {
  const { log, part, sort, label } = gardenPlan();
  const packet = { name: "packet", type: { is: "named", name: "Packet" } } as const;
  log.put({
    ...session,
    tool: "shape",
    of: part,
    files: [
      {
        path: "src/packets.ts",
        state: "new",
        things: [
          {
            name: "addPacket",
            text: "Add a packet.",
            step: sort,
            signature: {
              params: [packet],
              returns: { is: "id", of: "Packet" },
              fails: ["Duplicate"],
            },
          },
          { name: "trim", text: "Trim a name.", step: sort },
          { name: "Packet", text: "A packet.", step: sort, kind: "data", fields: [] },
        ],
      },
      {
        path: "src/labels.ts",
        state: "new",
        things: [
          {
            name: "labelAll",
            text: "Label the packets.",
            step: label,
            uses: ["addPacket"],
            signature: { params: [], written: "fun labelAll()" },
          },
        ],
      },
    ],
  });
  const plans = planningOf(log.events).plans;
  const find = (id: string) => {
    const step = plans.flatMap((plan) => plan.steps).find((each) => each.id === id);
    if (!step) throw new Error("no step");
    return step;
  };
  const first = await briefOf(deps, "garden", plans, find(sort));
  expect(first).toContain(
    "addPacket takes packet (Packet), gives back id of Packet, and can fail with Duplicate",
  );
  expect(first).not.toContain("trim takes");
  const second = await briefOf(deps, "garden", plans, find(label));
  expect(second).toContain("Names of other steps that this step uses, with what each promises:");
  expect(second).toContain(
    "- src/packets.ts: addPacket takes packet (Packet), gives back id of Packet",
  );
  expect(second).toContain("As written in the project's language: fun labelAll()");
});

test("a report longer than the limit is cut with a mark that says so", async () => {
  const { log, sort, label } = gardenPlan();
  const long = "Sorted. ".repeat(300);
  log.put({ ...session, tool: "build", step: sort });
  log.put({
    ...session,
    tool: "built",
    step: sort,
    outcome: "built",
    text: long,
    files: [],
    run: log.events.at(-1)?.id ?? "",
  });
  const plans = planningOf(log.events).plans;
  const step = plans.flatMap((plan) => plan.steps).find((each) => each.id === label);
  if (!step) throw new Error("no step");
  const brief = await briefOf(deps, "garden", plans, step);
  expect(brief).toContain("(cut here: the text is longer)");
  expect(brief).not.toContain(long);
});

test("the instruction about the latest words is the last line of the brief", async () => {
  const { log, sort } = gardenPlan();
  log.put({ ...session, tool: "build-back", step: sort, text: "The top tray." });
  const plans = planningOf(log.events).plans;
  const step = plans.flatMap((plan) => plan.steps).find((each) => each.id === sort);
  if (!step) throw new Error("no step");
  const brief = await briefOf(
    {
      ...deps,
      pages: { brief: async () => ["", "The rules for code of this project:", "- Small."] },
    },
    "garden",
    plans,
    step,
  );
  const last = brief.split("\n").at(-1) ?? "";
  expect(last).toContain("later words win");
});
