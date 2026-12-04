// The things that can be taken back in a project's planning and building, each with the events
// that make it and the things built on it.
import { isCall, type NeedOf, type TakeBackTarget } from "../../shared/planCalls.ts";
import { type Planning, stepsOf } from "../../shared/plans.ts";
import type { ChatEvent } from "../chats/types.ts";

// One thing, by its kind and what it is of: a step, a plan, or a decision.
export type Thing = Exclude<TakeBackTarget, { kind: "rewind" }>;
export const keyOf = (thing: Thing) =>
  `${thing.kind}:${"step" in thing ? thing.step : "of" in thing ? thing.of : thing.decision}`;

const BUILDING = ["build", "built", "build-back", "build-stop"];
const GATES = { contract: "contract", plan: "plan", shape: "shape" } as const;

// The events and the further things of each kind, read from the events that count now.
export function thingsIn(shown: readonly ChatEvent[], planning: Planning) {
  const calls = shown.filter((event) => event.kind === "call");
  const rows = stepsOf(planning.plans);
  const ids = (picked: readonly ChatEvent[]) => picked.map((event) => event.id);
  // A row and every subpart above it, up to its part.
  const within = (id: string): readonly string[] => {
    const row = rows.get(id);
    return row ? [id, ...within(row.under)] : [id];
  };
  // What needs `of` at `levels`: the rows that are built and the plans that are planned.
  const needing = (of: readonly string[], levels: readonly NeedOf[]) =>
    [
      ...[...rows.values()].map((row) => row.id),
      ...planning.plans.filter((plan) => plan.parent === null).map((plan) => plan.of),
    ].filter((each) =>
      planning.needs(each).some((need) => of.includes(need.on) && levels.includes(need.of)),
    );
  // A need on a step waits for its building; one on a part or subpart for its plan.
  const onNeed = (id: string, level: "contract" | "shape"): Thing => {
    const row = rows.get(id);
    return row && !row.sub ? { kind: "build", step: id } : { kind: level, of: id };
  };
  const gate = (level: keyof typeof GATES, of: string) => {
    const proposals = calls.filter(
      (event) => isCall(event, "propose") && event.operation === GATES[level] && event.value === of,
    );
    return [
      ...proposals,
      ...calls.filter(
        (event) => isCall(event, "decide") && event.level === level && event.of === of,
      ),
    ];
  };
  const rowsUnder = (of: string) =>
    calls.flatMap((event) =>
      isCall(event, "step") && (event.under ?? event.part) === of ? [event.id] : [],
    );
  // The rows that were committed after a step on the branch of its part.
  const laterOnBranch = (step: string) => {
    const built = calls.filter((event) => isCall(event, "built") && event.branch !== undefined);
    const first = built.find((event) => isCall(event, "built") && event.step === step);
    if (!first || !isCall(first, "built")) return [];
    return built
      .slice(built.indexOf(first) + 1)
      .flatMap((event) =>
        isCall(event, "built") && event.branch === first.branch ? [event.step] : [],
      );
  };
  const builtOn = (step: string): Thing[] => [
    ...needing(within(step), ["built"]).map((id): Thing => ({ kind: "build", step: id })),
    // What could only be planned once it was built is planned again from its contract on.
    ...needing(within(step), ["built-first"]).map((id) => onNeed(id, "contract")),
    ...laterOnBranch(step).map((id): Thing => ({ kind: "build", step: id })),
  ];

  // The events of one thing, and the things that go with it.
  function partsOf(thing: Thing): { events: readonly string[]; more: readonly Thing[] } {
    switch (thing.kind) {
      case "build": {
        const own = calls.filter(
          (event) => BUILDING.includes(event.tool) && "step" in event && event.step === thing.step,
        );
        const ok = { kind: "look", step: thing.step } as const;
        return { events: ids(own), more: [ok, ...builtOn(thing.step)] };
      }
      case "look": {
        const own = calls.filter((event) => isCall(event, "step-ok") && event.step === thing.step);
        return { events: ids(own), more: builtOn(thing.step) };
      }
      case "row": {
        const own = calls.filter(
          (event) =>
            (isCall(event, "step") && event.id === thing.step) ||
            ((isCall(event, "step-edit") || isCall(event, "step-drop")) &&
              event.step === thing.step),
        );
        const sub = rows.get(thing.step)?.sub === true;
        const build = { kind: "build", step: thing.step } as const;
        return {
          events: ids(own),
          more: [build, ...(sub ? [{ kind: "planning", of: thing.step } as const] : [])],
        };
      }
      case "shape": {
        const own = calls.filter((event) => isCall(event, "shape") && event.of === thing.of);
        const steps = rowsUnder(thing.of).filter((id) => rows.get(id)?.sub !== true);
        return {
          events: ids([...own, ...gate("shape", thing.of)]),
          more: [
            ...steps.map((step): Thing => ({ kind: "build", step })),
            ...needing(within(thing.of), ["shape", "built", "built-first"]).map((id) =>
              onNeed(id, "shape"),
            ),
          ],
        };
      }
      case "plan":
        return {
          events: ids(gate("plan", thing.of)),
          more: [
            ...rowsUnder(thing.of).map((step): Thing => ({ kind: "row", step })),
            { kind: "shape", of: thing.of },
          ],
        };
      case "contract": {
        // The lines written on the roadmap, before the part was planned, stay.
        const own = calls.filter(
          (event) =>
            isCall(event, "contract") && event.of === thing.of && event.thread === thing.of,
        );
        return {
          events: ids([...own, ...gate("contract", thing.of)]),
          more: [
            { kind: "plan", of: thing.of },
            ...needing(within(thing.of), ["contract", "shape", "built", "built-first"]).map((id) =>
              onNeed(id, "contract"),
            ),
          ],
        };
      }
      case "planning": {
        const own = shown.filter(
          (event) =>
            event.thread === thing.of ||
            ((isCall(event, "part-plan") ||
              isCall(event, "waits") ||
              isCall(event, "run-pause") ||
              isCall(event, "run-resume")) &&
              event.part === thing.of),
        );
        return { events: ids(own), more: [{ kind: "contract", of: thing.of }] };
      }
      case "decision": {
        const decided = calls.find((event) => event.id === thing.decision);
        if (!decided || !isCall(decided, "decide")) return { events: [], more: [] };
        return { events: [decided.id], more: [{ kind: decided.level, of: decided.of }] };
      }
    }
  }
  return { partsOf, rows };
}
