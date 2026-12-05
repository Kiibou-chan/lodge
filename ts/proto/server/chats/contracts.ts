// The calls of a session beside a plan's rows: the contract of a part or subpart, the shape of
// the code for a plan's steps, and the decisions it notes in either or in a plan.
import type { ContractLine, Elsewhere, PlanNote, ShapeFile } from "../../shared/planCalls.ts";
import { type Plan, planningOf, planOn, plansOf, stepsOf } from "../../shared/plans.ts";
import { decidedQuestion, questionsTooEarly, waysIn } from "../questions/calls.ts";
import { talkTooEarly } from "../talk/calls.ts";
import type { ChatLog } from "./log.ts";
import { planOf, shapeNotesOf } from "./planning.ts";
import { partOf, recordsOf } from "./roadmap.ts";
import { shapeMore } from "./shapeMore.ts";
import { standing } from "./standing.ts";

type Body = Readonly<Record<string, unknown>>;
const call = { kind: "call", by: "session" } as const;
const LEVELS = ["contract", "plan", "shape"] as const;

const textIn = (from: Body, name: string, of: string) => {
  const value = from[name];
  if (typeof value !== "string" || value.trim() === "")
    throw new Error(`${of} needs "${name}" as text`);
  return value.trim();
};
const listIn = (from: Body, name: string, of: string): readonly Body[] => {
  const value = from[name] ?? [];
  if (!Array.isArray(value) || value.some((each) => typeof each !== "object" || each === null))
    throw new Error(`${of} takes "${name}" as a list`);
  return value as Body[];
};

// What a contract is of: a part of the roadmap, or a subpart that a plan names. With the part it
// belongs to, or a refusal.
function thingOf(log: ChatLog, id: unknown) {
  const { plans } = planningOf(log.events);
  const row = stepsOf(plans).get(String(id));
  if (row && !row.sub)
    throw new Error(
      `“${row.name}” is a step: a contract is of a part or of a subpart. A step says what it builds in its own text`,
    );
  const part = partOf(log, row ? row.part : id);
  return { id: row?.id ?? part.id, name: row?.name ?? part.name, part };
}

// The place of the built line a line of a later round changes, where it names one, or a refusal.
function wasIn(log: ChatLog, of: string, line: Body) {
  const was = line["was"];
  if (was === undefined) return {};
  const built = planOn(plansOf(log.events), of)?.earlier.at(-1)?.lines ?? [];
  if (built.length === 0)
    throw new Error(
      '"was" is for a later round of a part, which changes a line of its built contract; leave it out here',
    );
  if (typeof was !== "number" || !Number.isInteger(was) || was < 1 || was > built.length)
    throw new Error(
      `"was" is the place of a line of the built contract, from 1 to ${built.length}: ${built.map((each, at) => `${at + 1} “${each.text}”`).join(", ")}`,
    );
  return { was };
}

function linesOf(log: ChatLog, part: ReturnType<typeof partOf>, of: string, body: Body) {
  const own = recordsOf(log, part).map((each) => each.ref);
  const lines = listIn(body, "lines", "contract").map((line): ContractLine => {
    const from = line["from"] ?? [];
    if (!Array.isArray(from) || from.some((each) => typeof each !== "string"))
      throw new Error('a line of a contract takes "from" as a list of record IDs');
    const apart = (from as string[]).filter((ref) => !own.includes(ref));
    if (apart.length > 0)
      throw new Error(
        `${apart.join(", ")} ${apart.length === 1 ? "is no record" : "are no records"} of the part “${part.name}”: a line names in "from" the records of its part it comes from, which are ${own.join(", ") || "none"}; a line that comes from none is yours, with an empty "from"`,
      );
    return {
      text: textIn(line, "text", "a line of a contract"),
      from: from as string[],
      ...wasIn(log, of, line),
    };
  });
  if (lines.length === 0)
    throw new Error('a contract has at least one line: give "lines", each with "text" and "from"');
  return lines;
}

// The calls of a session that write a contract, a shape of the code, or a decision. Answers
// undefined for any other tool.
export function contractCall(log: ChatLog, body: Body): unknown {
  switch (body["tool"]) {
    case "contract": {
      const thing = thingOf(log, body["of"]);
      const parts = standing(log).parts;
      const elsewhere = listIn(body, "elsewhere", "contract").map((each): Elsewhere => {
        const other = parts.find((part) => part.id === each["part"]);
        if (!other || other.id === thing.part.id)
          throw new Error(
            `"elsewhere" names what another part covers, with "part" the ID of that part: one of ${parts
              .filter((part) => part.id !== thing.part.id)
              .map((part) => part.id)
              .join(", ")}`,
          );
        return { text: textIn(each, "text", "an entry of elsewhere"), part: other.id };
      });
      const before = planningOf(log.events).contracts.get(thing.id);
      const made = log.put({
        ...call,
        tool: "contract",
        of: thing.id,
        lines: linesOf(log, thing.part, thing.id, body),
        ...(elsewhere.length > 0 ? { elsewhere } : {}),
      });
      return {
        id: made.id,
        ...(before?.state === "accepted"
          ? {
              note: `the contract of “${thing.name}” was approved: propose it again, and say in your reply which line changed and why`,
            }
          : {}),
      };
    }
    case "shape": {
      const plan = planOf(log, body["of"]);
      // The shape of a later round still holds what the steps of the earlier rounds wrote.
      const direct = [...plan.earlier.flatMap((round) => round.steps), ...plan.steps].filter(
        (step) => !step.sub,
      );
      if (direct.length === 0)
        throw new Error(
          `the plan of “${plan.name}” has no step that is built directly: a shape of the code is written for the plan whose steps builders build`,
        );
      const files = listIn(body, "files", "shape").map((file): ShapeFile => {
        const state = file["state"];
        if (state !== "new" && state !== "changed")
          throw new Error('a file of a shape has "state": "new" or "changed"');
        return {
          path: textIn(file, "path", "a file of a shape"),
          state,
          things: listIn(file, "things", "a file of a shape").map((thing) => {
            const step = thing["step"];
            if (step !== undefined && !direct.some((each) => each.id === step))
              throw new Error(
                `${String(step)} is no step of the plan of “${plan.name}”: "step" names the step that writes the thing, one of ${direct.map((each) => each.id).join(", ")}`,
              );
            return {
              name: textIn(thing, "name", "a thing of a shape"),
              text: textIn(thing, "text", "a thing of a shape"),
              ...(typeof step === "string" ? { step } : {}),
            };
          }),
        };
      });
      if (files.length === 0)
        throw new Error('a shape of the code has at least one file in "files"');
      const more = shapeMore(body, files, plan, plansOf(log.events));
      return { id: log.put({ ...call, tool: "shape", of: plan.of, ...more }).id };
    }
    case "decide": {
      const level = body["level"] as (typeof LEVELS)[number];
      if (!LEVELS.includes(level))
        throw new Error(`decide takes "level": one of ${LEVELS.join(", ")}`);
      const thing = level === "contract" ? thingOf(log, body["of"]) : planOf(log, body["of"]);
      const of = "of" in thing ? thing.of : thing.id;
      const rows = stepsOf(planningOf(log.events).plans);
      const touches = body["touches"];
      if (
        touches !== undefined &&
        (!Array.isArray(touches) || touches.some((row) => !rows.has(String(row))))
      )
        throw new Error('"touches" names the steps that depend on the decision, by their IDs');
      const dropped = waysIn(body, "dropped", "decide");
      const question =
        body["question"] == null ? undefined : decidedQuestion(log, of, body["question"]);
      const made = log.put({
        ...call,
        tool: "decide",
        of,
        level,
        text: textIn(body, "text", "decide"),
        why: textIn(body, "why", "decide"),
        ...(touches !== undefined ? { touches: touches as string[] } : {}),
        ...(dropped.length > 0 ? { dropped } : {}),
        ...(question !== undefined ? { question } : {}),
      });
      return { decision: made.id };
    }
    default:
      return undefined;
  }
}

// Puts the proposal of a contract, in place of an earlier one that still waits.
export function proposeContract(log: ChatLog, body: Body) {
  const thing = thingOf(log, body["value"]);
  const { plans, contracts } = planningOf(log.events);
  const plan = planOn(plans, thing.id);
  if (!plan)
    throw new Error(
      thing.id === thing.part.id
        ? `the author has not started the plan of “${thing.name}”: a part's contract is proposed when the author plans the part, and until then it stands as you wrote it`
        : `the subpart “${thing.name}” has no plan yet: its contract is proposed once the author has approved the plan it is in`,
    );
  const early = questionsTooEarly(log, plan.of) ?? talkTooEarly(log, plan.of, "contract");
  if (early !== null) throw new Error(early);
  const contract = contracts.get(thing.id) ?? plan.contract;
  if (contract.lines.length === 0)
    throw new Error(`“${thing.name}” has no contract yet: write it with contract first`);
  if (contract.state === "accepted")
    throw new Error(
      `the contract of “${thing.name}” is approved already, and nothing in it changed`,
    );
  if (contract.proposal !== null)
    log.put({ ...call, tool: "retract", proposal: contract.proposal });
  return log.put({
    ...call,
    tool: "propose",
    operation: "contract",
    title: `Contract of “${thing.name}”`,
    text: typeof body["text"] === "string" ? body["text"] : "",
    value: thing.id,
    ...(contract.hers ? { must: "change" as const } : {}),
  });
}

// Why the shape of the code of a plan cannot be proposed yet; null where it can.
export function shapeTooEarly(plan: Plan): string | null {
  if (plan.proposal !== null || plan.steps.some((step) => step.state === "draft"))
    return `the plan of “${plan.name}” has steps the author has not approved: the shape of the code is proposed once the author has approved the plan`;
  if (plan.shape.files.length === 0)
    return `“${plan.name}” has no shape of the code yet: write it with shape first`;
  if (plan.shape.state === "accepted")
    return `the shape of the code for “${plan.name}” is approved already, and nothing in it changed`;
  const written = new Set(
    plan.shape.files.flatMap((file) => file.things.flatMap((thing) => thing.step ?? [])),
  );
  const bare = plan.steps.filter((step) => !step.sub && !written.has(step.id));
  if (bare.length === 0) return null;
  return `no thing of the shape is written by ${bare.map((step) => `${step.id} “${step.name}”`).join(", ")}: name in "step" of each thing the step that writes it, so that every step writes something`;
}

// Puts the proposal of a shape of the code, in place of an earlier one that still waits.
export function proposeShape(log: ChatLog, body: Body, found: readonly PlanNote[] = []) {
  const plan = planOf(log, body["value"]);
  const early = shapeTooEarly(plan) ?? talkTooEarly(log, plan.of, "shape");
  if (early !== null) throw new Error(early);
  if (plan.shape.proposal !== null)
    log.put({ ...call, tool: "retract", proposal: plan.shape.proposal });
  return log.put({
    ...call,
    tool: "propose",
    operation: "shape",
    title: `Shape of the code for “${plan.name}”`,
    text: typeof body["text"] === "string" ? body["text"] : "",
    value: plan.of,
    ...shapeNotesOf(found),
    ...(plan.shape.hers
      ? { must: "change" as const }
      : found.length > 0
        ? { must: "problem" as const }
        : {}),
  });
}
