import {
  type Plan,
  planningOf,
  planOn,
  plansOf,
  ringWith,
  type StepNote,
  stepsOf,
} from "../../shared/plans.ts";
import type { Seeder } from "../seed/agent.ts";
import type { ChatLog } from "./log.ts";
import { askedNow } from "./points.ts";
import { partOf, recordsOf } from "./roadmap.ts";
import { standing } from "./standing.ts";

type Body = Readonly<Record<string, unknown>>;
const call = { kind: "call", by: "session" } as const;

const textOf = (body: Body, name: string) => {
  const value = body[name];
  if (typeof value !== "string" || value.trim() === "")
    throw new Error(`${String(body["tool"])} needs "${name}" as text`);
  return value.trim();
};
const textsOf = (body: Body, name: string) => {
  const value = body[name] ?? [];
  if (!Array.isArray(value) || value.some((each) => typeof each !== "string"))
    throw new Error(`${String(body["tool"])} takes "${name}" as a list of texts`);
  return value as string[];
};

// The plan of a part or of a subpart, by its ID, or a refusal: the author starts each part's plan
// on the roadmap, and a subpart has a plan once the plan above it has a go.
export function planOf(log: ChatLog, id: unknown): Plan {
  const plans = plansOf(log.events);
  const plan = planOn(plans, String(id));
  if (plan) return plan;
  const row = [...stepsOf(plans).values()].find((each) => each.id === id);
  if (row)
    throw new Error(
      row.sub
        ? `the subpart “${row.name}” has no plan yet: the plan it is in needs its go first`
        : `“${row.name}” is a step, which is built directly and has no plan of its own`,
    );
  const part = partOf(log, id);
  throw new Error(
    `the author has not started the plan of “${part.name}”: she does that on the roadmap, and rows are named only for a part whose plan she started`,
  );
}
// What a plan may build: the records of its part for a part's plan, and the records its subpart
// names for a subpart's.
export function recordsFor(log: ChatLog, plan: Plan): readonly string[] {
  const row = stepsOf(plansOf(log.events)).get(plan.of);
  return row ? row.records : recordsOf(log, partOf(log, plan.part)).map((each) => each.ref);
}
// The records a row names, which are records its plan may build, or a refusal.
function recordsIn(log: ChatLog, plan: Plan, named: readonly string[]) {
  const own = recordsFor(log, plan);
  const apart = named.filter((id) => !own.includes(id));
  if (apart.length > 0)
    throw new Error(
      `${apart.join(", ")} ${apart.length === 1 ? "is no record" : "are no records"} that “${plan.name}” builds: a row names records of its own plan, which are ${own.join(", ") || "none"}`,
    );
  return named;
}
// The steps a step comes after, or a refusal: each exists, and none comes after this one.
function afterIn(log: ChatLog, named: readonly string[], step: string | null) {
  const plans = plansOf(log.events);
  const all = stepsOf(plans);
  const unknown = named.filter((id) => !all.has(id));
  if (unknown.length > 0)
    throw new Error(
      `no step ${unknown.join(", ")}: "after" names steps by their IDs, of this plan or of another part's; the steps so far are ${[...all.keys()].join(", ") || "none"}`,
    );
  if (step !== null && ringWith(plans, step, named))
    throw new Error("these steps would come after each other in a ring: leave one of them out");
  return named;
}
// A step of this chat that has no go yet, or a refusal.
function draftOf(log: ChatLog, id: unknown) {
  const plans = plansOf(log.events);
  const step = stepsOf(plans).get(String(id));
  if (!step) throw new Error(`no step ${String(id)} in this chat`);
  if (step.state !== "draft")
    throw new Error(
      `the step “${step.name}” has the author's go and is not changed here: say in your reply what should change, and name a further step where the plan needs one`,
    );
  return { step, plan: planOn(plans, step.under) as Plan };
}

// The calls of a session that work out a part's plan. Answers undefined for any other tool.
export function planCall(log: ChatLog, body: Body): unknown {
  switch (body["tool"]) {
    case "step": {
      const plan = planOf(log, body["of"] ?? body["part"]);
      if (plan.contract.state !== "accepted")
        throw new Error(
          `the contract of “${plan.name}” has no go yet: write it with contract and propose it, and name rows once it is accepted`,
        );
      const sub = body["sub"] === true;
      const made = log.put({
        ...call,
        tool: "step",
        part: plan.part,
        ...(plan.of !== plan.part ? { under: plan.of } : {}),
        ...(sub ? { sub } : {}),
        name: textOf(body, "name"),
        text: textOf(body, "text"),
        shows: sub ? "" : textOf(body, "shows"),
        records: recordsIn(log, plan, textsOf(body, "records")),
        after: afterIn(log, textsOf(body, "after"), null),
        ...(body["look"] === true ? { look: true } : {}),
      });
      return { step: made.id };
    }
    case "step-edit": {
      const { step, plan } = draftOf(log, body["step"]);
      const how = {
        ...(body["name"] !== undefined ? { name: textOf(body, "name") } : {}),
        ...(body["text"] !== undefined ? { text: textOf(body, "text") } : {}),
        ...(body["shows"] !== undefined ? { shows: textOf(body, "shows") } : {}),
        ...(body["records"] !== undefined
          ? { records: recordsIn(log, plan, textsOf(body, "records")) }
          : {}),
        ...(body["after"] !== undefined
          ? { after: afterIn(log, textsOf(body, "after"), step.id) }
          : {}),
        ...(typeof body["look"] === "boolean" ? { look: body["look"] } : {}),
      };
      if (Object.keys(how).length === 0)
        throw new Error(
          'step-edit changes "name", "text", "shows", "records", "after", or "look": give at least one',
        );
      return { id: log.put({ ...call, tool: "step-edit", step: step.id, ...how }).id };
    }
    case "step-drop":
      return {
        id: log.put({ ...call, tool: "step-drop", step: draftOf(log, body["step"]).step.id }).id,
      };
    default:
      return undefined;
  }
}

// Why a plan cannot be proposed yet; null where it can. `leaves` are the records the session says
// the plan leaves unbuilt.
export function planTooEarly(log: ChatLog, plan: Plan, leaves: readonly string[]): string | null {
  if (plan.contract.state !== "accepted")
    return `the contract of “${plan.name}” has no go yet: propose it first, and the plan once it is accepted`;
  const fresh = plan.steps.filter((step) => step.state === "draft");
  if (fresh.length === 0)
    return "no row of this plan waits for a go: name its steps and subparts with step first";
  const { ofPoint } = standing(log);
  // A point of no part may be about this plan as well.
  const open = askedNow(log.events).filter(
    (point) => (ofPoint.get(point.id) ?? plan.part) === plan.part,
  );
  if (open.length > 0) {
    const one = open.length === 1;
    return `${open.map((each) => each.id).join(", ")} ${one ? "is" : "are"} asked now and not settled, and ${one ? "its answer" : "their answers"} could change the rows: propose the plan in a turn after ${one ? "it is" : "they are"} settled, and end this turn without it`;
  }
  const { contracts } = planningOf(log.events);
  const bare = fresh.filter((row) => row.sub && !contracts.get(row.id)?.lines.length);
  if (bare.length > 0)
    return `${bare.map((row) => `${row.id} “${row.name}”`).join(", ")} ${bare.length === 1 ? "is a subpart" : "are subparts"} without a contract: write what each can do when it is built with contract, "of" its ID, before you propose the plan`;
  const built = new Set([...plan.steps.flatMap((step) => step.records), ...leaves]);
  const unbuilt = recordsFor(log, plan).filter((ref) => !built.has(ref));
  if (unbuilt.length === 0) return null;
  return `no row builds ${unbuilt.join(", ")}: name each in "records" of the row that builds it, or of several where each builds a portion; a record this plan builds nothing of goes into "leaves" of the proposal, and the page then says so`;
}

// Puts the proposal of a plan's rows, in place of an earlier one that still waits.
export function proposePlan(log: ChatLog, body: Body, notes: readonly StepNote[]) {
  const plan = planOf(log, body["value"]);
  const leaves = recordsIn(log, plan, textsOf(body, "leaves"));
  const early = planTooEarly(log, plan, leaves);
  if (early !== null) throw new Error(early);
  if (plan.proposal !== null) log.put({ ...call, tool: "retract", proposal: plan.proposal });
  const must = plan.hers ? "change" : notes.length > 0 ? "problem" : null;
  return log.put({
    ...call,
    tool: "propose",
    operation: "plan",
    title: `Plan for “${plan.name}”`,
    text: textOf(body, "text"),
    value: plan.of,
    ...(notes.length > 0 ? { notes } : {}),
    ...(leaves.length > 0 ? { leaves } : {}),
    ...(must ? { must } : {}),
  });
}

// The go for a plan: each row without a task becomes one under the plan of its part, since
// lodge's tasks nest one level deep and a subpart cannot hold tasks of its own. Answers with the
// task of each row.
export async function acceptPlan(seeder: Seeder, log: ChatLog, of: string) {
  const plan = planOf(log, of);
  const root = planOn(plansOf(log.events), plan.part)?.task ?? null;
  const tasks: Record<string, string> = {};
  for (const step of plan.steps.filter((each) => each.state === "draft" && each.task === null)) {
    const made = await seeder.agent("task-new", {
      title: step.name,
      text: step.sub ? step.text : `${step.text}\nDone when: ${step.shows}`,
      kind: "task",
      ...(root !== null ? { parent: root } : {}),
      assignee: null,
    });
    tasks[step.id] = made["id"] as string;
  }
  return { plan: plan.task, tasks };
}
