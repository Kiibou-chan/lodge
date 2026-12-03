import { type Plan, plansOf, ringWith, type StepNote, stepsOf } from "../../shared/plans.ts";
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

// The plan the author started for a part, or a refusal: she starts each plan on the roadmap.
function planOf(log: ChatLog, id: unknown): Plan {
  const part = partOf(log, id);
  const plan = plansOf(log.events).find((each) => each.part === part.id);
  if (!plan)
    throw new Error(
      `the author has not started the plan of “${part.name}”: she does that on the roadmap, and steps are named only for a part whose plan she started`,
    );
  return plan;
}
// The records a step names, which are records of its part, or a refusal.
function recordsIn(log: ChatLog, plan: Plan, named: readonly string[]) {
  const own = recordsOf(log, partOf(log, plan.part)).map((each) => each.ref);
  const apart = named.filter((id) => !own.includes(id));
  if (apart.length > 0)
    throw new Error(
      `${apart.join(", ")} ${apart.length === 1 ? "is no record" : "are no records"} of the part “${plan.partName}”: a step names records of its own part, which are ${own.join(", ") || "none"}`,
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
  return { step, plan: plans.find((each) => each.part === step.part) as Plan };
}

// The calls of a session that work out a part's plan. Answers undefined for any other tool.
export function planCall(log: ChatLog, body: Body): unknown {
  switch (body["tool"]) {
    case "step": {
      const plan = planOf(log, body["part"]);
      const made = log.put({
        ...call,
        tool: "step",
        part: plan.part,
        name: textOf(body, "name"),
        text: textOf(body, "text"),
        shows: textOf(body, "shows"),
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

// Why a part's plan cannot be proposed yet; null where it can. `leaves` are the records the
// session says the plan leaves unbuilt.
export function planTooEarly(log: ChatLog, plan: Plan, leaves: readonly string[]): string | null {
  if (!plan.steps.some((step) => step.state === "draft"))
    return "no step of this plan waits for the author's go: name its steps with step first";
  const { ofPoint } = standing(log);
  // A point of no part may be about this plan as well.
  const open = askedNow(log.events).filter(
    (point) => (ofPoint.get(point.id) ?? plan.part) === plan.part,
  );
  if (open.length > 0) {
    const one = open.length === 1;
    return `${open.map((each) => each.id).join(", ")} ${one ? "is" : "are"} asked now and not settled, and ${one ? "its answer" : "their answers"} could change the steps: propose the plan in a turn after ${one ? "it is" : "they are"} settled, and end this turn without it`;
  }
  const built = new Set([...plan.steps.flatMap((step) => step.records), ...leaves]);
  const unbuilt = recordsOf(log, partOf(log, plan.part)).filter((each) => !built.has(each.ref));
  if (unbuilt.length === 0) return null;
  return `no step builds ${unbuilt.map((each) => `${each.ref} “${each.title}”`).join(", ")}: name each in "records" of the step that builds it, or of several where each builds a portion; a record this plan builds nothing of goes into "leaves" of the proposal, and the page then says so`;
}

// Puts the proposal of a part's plan, in place of an earlier one that still waits.
export function proposePlan(log: ChatLog, body: Body, notes: readonly StepNote[]) {
  const plan = planOf(log, body["value"]);
  const leaves = recordsIn(log, plan, textsOf(body, "leaves"));
  const early = planTooEarly(log, plan, leaves);
  if (early !== null) throw new Error(early);
  if (plan.proposal !== null) log.put({ ...call, tool: "retract", proposal: plan.proposal });
  return log.put({
    ...call,
    tool: "propose",
    operation: "plan",
    title: `Plan for “${plan.partName}”`,
    text: textOf(body, "text"),
    value: plan.part,
    ...(notes.length > 0 ? { notes } : {}),
    ...(leaves.length > 0 ? { leaves } : {}),
  });
}

// The author's go for a part's plan: each step without one becomes a task under the plan's.
// Answers with the task of each step.
export async function acceptPlan(seeder: Seeder, log: ChatLog, part: string) {
  const plan = planOf(log, part);
  const tasks: Record<string, string> = {};
  for (const step of plan.steps.filter((each) => each.state === "draft")) {
    const made = await seeder.agent("task-new", {
      title: step.name,
      text: `${step.text}\nDone when: ${step.shows}`,
      kind: "task",
      parent: plan.task,
      assignee: null,
    });
    tasks[step.id] = made["id"] as string;
  }
  return { plan: plan.task, tasks };
}

const STANDS = {
  planning: "not proposed yet",
  proposed: "proposed, and it waits for her go",
  building: "has her go, and its steps are being built",
  built: "built",
} as const;
// What a turn is told at its start about the plans the author started; empty where there is none.
export function planningNote(log: ChatLog): string {
  const plans = plansOf(log.events).filter((plan) => plan.state !== "built");
  if (plans.length === 0) return "";
  const { ofPoint } = standing(log);
  const asked = askedNow(log.events);
  return [
    "",
    "Plans of parts that the author started:",
    ...plans.map((plan) => {
      const records = recordsOf(log, partOf(log, plan.part)).map((each) => each.ref);
      const open = asked.filter((point) => ofPoint.get(point.id) === plan.part);
      return [
        `- Part ${plan.part} “${plan.partName}”: ${STANDS[plan.state]}.`,
        `Its records: ${records.join(", ") || "none"}.`,
        open.length > 0 ? `Asked now for it: ${open.map((point) => point.id).join(", ")}.` : "",
        plan.steps.length > 0
          ? `Its steps: ${plan.steps.map((step) => `${step.id} “${step.name}” (${step.state})`).join(", ")}.`
          : "It has no steps yet.",
      ]
        .filter(Boolean)
        .join(" ");
    }),
  ].join("\n");
}
