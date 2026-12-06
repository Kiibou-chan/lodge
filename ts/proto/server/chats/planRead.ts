// The call in which a plan's session says what it read to work the plan out.
import { planFindings } from "../../shared/planCheck.ts";
import { planningOf, plansOf } from "../../shared/plans.ts";
import type { ChatLog } from "./log.ts";
import { planOf } from "./planning.ts";

type Body = Readonly<Record<string, unknown>>;

const textsIn = (body: Body, name: string) => {
  const value = body[name] ?? [];
  if (!Array.isArray(value) || value.some((each) => typeof each !== "string" || each === ""))
    throw new Error(`plan-read takes "${name}" as a list of texts`);
  return value as string[];
};

// Answers undefined for any other tool.
export function planReadCall(log: ChatLog, body: Body): unknown {
  if (body["tool"] !== "plan-read") return undefined;
  const plan = planOf(log, body["of"]);
  const { names } = planningOf(log.events);
  const named = (name: string) => {
    const ids = textsIn(body, name);
    const apart = ids.filter((id) => !names.has(id));
    if (apart.length > 0)
      throw new Error(
        `${apart.join(", ")} ${apart.length === 1 ? "is no part or subpart" : "are no parts or subparts"} of the project: "${name}" names parts and subparts by their IDs`,
      );
    return ids;
  };
  const made = log.put({
    kind: "call",
    by: "session",
    tool: "plan-read",
    of: plan.of,
    records: textsIn(body, "records"),
    contracts: named("contracts"),
    shapes: named("shapes"),
    files: textsIn(body, "files"),
  });
  return { id: made.id };
}

// What `plan-shape` gives: each file of the plan's current shape with its things, and the
// findings of the plan check for the plan, the same the page shows. Answers undefined for any
// other tool.
export function planShapeCall(log: ChatLog, body: Body): unknown {
  if (body["tool"] !== "plan-shape") return undefined;
  const plan = planOf(log, body["of"]);
  return {
    files: plan.shape.files,
    findings: planFindings(plan, plansOf(log.events)),
  };
}
