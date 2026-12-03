// What each proposal that waits for the author holds up, worked out from the chat's plans.
import { countOf, type Follower, type HeldUp } from "../../shared/holdsUp.ts";
import { isCall } from "../../shared/planCalls.ts";
import { type Planning, planningOf, type Step } from "../../shared/plans.ts";
import { visible } from "../../shared/takeback.ts";
import type { ChatEvent } from "../chats/types.ts";

const GATED = ["contract", "plan", "shape"];

// The things that wait on `of`: its rows not yet built, and every part, subpart, and step that
// needs something of it. Each is named once, under the first thing that holds it up.
function followersOf(planning: Planning, of: string, seen: Set<string>): Follower[] {
  const steps = planning.plans.flatMap((plan) => plan.steps);
  const parts = planning.plans.filter((plan) => plan.parent === null);
  const direct: { id: string; kind: Follower["kind"]; why: Follower["why"] }[] = [
    ...steps
      .filter((step: Step) => step.under === of && step.state !== "built")
      .map((step) => ({ id: step.id, kind: step.sub ? "subpart" : "step", why: "row" }) as const),
    ...parts.flatMap((plan) =>
      plan.needs
        .filter((need) => need.on === of)
        .map((need) => ({ id: plan.of, kind: "part", why: need.of }) as const),
    ),
    ...steps.flatMap((step) =>
      step.state === "built"
        ? []
        : step.needs
            .filter((need) => need.on === of)
            .map(
              (need) =>
                ({ id: step.id, kind: step.sub ? "subpart" : "step", why: need.of }) as const,
            ),
    ),
  ];
  const fresh = direct.filter((each) => !seen.has(each.id));
  for (const each of fresh) seen.add(each.id);
  return fresh.map((each) => ({
    ...each,
    name: planning.names.get(each.id) ?? each.id,
    followers: followersOf(planning, each.id, seen),
  }));
}

// Every proposal of a contract, plan, or shape of the code that waits in a project, with what
// it holds up.
export function holdsUpIn(project: string, all: readonly ChatEvent[]): HeldUp[] {
  const events = visible(all);
  const planning = planningOf(events);
  const waiting = new Set(
    planning.plans.flatMap((plan) => [plan.proposal, plan.contract.proposal, plan.shape.proposal]),
  );
  return events.flatMap((event): HeldUp[] => {
    if (!isCall(event, "propose") || !GATED.includes(event.operation) || !waiting.has(event.id))
      return [];
    const followers = followersOf(planning, event.value, new Set([event.value]));
    return [{ project, proposal: event.id, followers, count: countOf(followers) }];
  });
}
