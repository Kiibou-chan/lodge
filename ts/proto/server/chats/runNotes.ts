// What the session of a plan's own chat is told about the planning: at the start of a turn, and
// after each contract, plan, or shape of the code it proposes.
import { isBuildThread } from "../../shared/building.ts";
import type { Level, Need } from "../../shared/planCalls.ts";
import { planFindings } from "../../shared/planCheck.ts";
import { stepsOfEvents } from "../../shared/planSteps.ts";
import { type Hold, type Plan, type Planning, planningOf, planOn } from "../../shared/plans.ts";
import { type RunTask, runOf } from "../../shared/run.ts";
import { visible } from "../../shared/takeback.ts";
import { talkOf } from "../../shared/talk.ts";
import { questionsNext } from "../questions/notes.ts";
import { taskInTalk } from "../talk/current.ts";
import { talkNext, talksSoFar } from "../talk/notes.ts";
import { buildNote } from "./buildNotes.ts";
import type { ChatLog } from "./log.ts";
import { recordsFor } from "./planning.ts";
import { askedIn } from "./points.ts";
import { recordsOf } from "./roadmap.ts";
import { roundNote } from "./roundNotes.ts";
import { standing } from "./standing.ts";
import type { ChatEvent } from "./types.ts";

type Proposal = Extract<ChatEvent, { tool: "propose" }>;
const GATED: readonly string[] = ["contract", "plan", "shape"];
const NAMES = {
  questions: "detail questions",
  contract: "contract",
  plan: "plan",
  shape: "shape of the code",
} as const;
const WAIT_NAMES: Readonly<Record<Level, string>> = {
  contract: "each contract",
  plan: "each plan",
  shape: "each shape of the code",
  step: "every built step",
};
const NEEDED = {
  contract: "the contract of",
  shape: "the shape of the code of",
  built: "built:",
  "built-first": "built before planning:",
} as const;

const planOfProposal = (log: ChatLog, proposal: Proposal) => {
  const planning = planningOf(log.events);
  return { planning, plan: planOn(planning.plans, proposal.value) };
};

// Whether the session approves what it proposed here itself: the author did not choose to wait
// at this level, and none of the three cases holds in which it always waits for the author.
export function sessionGives(log: ChatLog, proposal: Proposal): boolean {
  if (!GATED.includes(proposal.operation) || proposal.must !== undefined) return false;
  const { planning, plan } = planOfProposal(log, proposal);
  if (!plan || planning.waits(plan.part).includes(proposal.operation as Level)) return false;
  return proposal.operation !== "contract" || askedIn(log, plan).length === 0;
}

const heldWords = (held: readonly Hold[]) =>
  held.map((hold) => `${NEEDED[hold.of]} “${hold.name}” (${hold.on})`).join(", ");
const nextWords = (task: RunTask | null) => {
  if (task === null)
    return "The contract, the plan, and the shape of the code here are approved. End your turn after your reply.";
  const thing = `“${task.name}” (${task.of})`;
  if (task.state === "held")
    return `The ${NAMES[task.level]} of ${thing} waits for something it needs that is not there yet: ${heldWords(task.held)}. End your turn after your reply, because nothing can be planned until that is there. This chat continues by itself once it is.`;
  if (task.level === "contract")
    return `Next is the contract of ${thing}: read it against the records, tighten it with contract where it is rough, ask what only the author can settle, and propose it.`;
  if (task.level === "plan")
    return `Next is the plan of ${thing}. Name its steps with step, "of": "${task.of}". Give each step the contract lines it works on and what it needs of other steps and parts. Write the contract of each subpart, then propose the plan.`;
  return `Next is the shape of the code for ${thing}: write it with shape and propose it.`;
};

// What is next in a plan's chat: the talk before its next task while that is not done, and the
// task itself after it.
function nextIn(log: ChatLog, task: RunTask | null): string {
  const level = taskInTalk(task);
  if (task === null || level === null) return nextWords(task);
  const talk = talkOf(log.events, task.of, level);
  if (talk.done)
    return `${nextWords(task)} Write it from what its talk settled, and note with decide what the author could have decided differently.`;
  const list = planningOf(log.events).questions(task.of);
  const others = standing(log)
    .parts.filter((part) => part.id !== task.of && part.state !== "dropped")
    .map(
      (part) =>
        `  - ${part.id} “${part.name}”: ${part.text} It rests on: ${
          recordsOf(log, part)
            .map((each) => `${each.ref} “${each.title}”`)
            .join(", ") || "no record"
        }.`,
    );
  return talkNext(task.name, task.of, level, talk, list.dropped ? list.questions : [], others);
}

// What the session is told once it has proposed a contract, a plan, or a shape of the code.
// `given` says whether the approval was its own.
export function afterProposal(log: ChatLog, proposal: Proposal, given: boolean): string {
  const { planning, plan } = planOfProposal(log, proposal);
  const run = plan ? runOf(planning, plan.of) : null;
  const name = NAMES[proposal.operation as keyof typeof NAMES];
  if (!given) {
    const why =
      proposal.must === "change"
        ? "it changes something the author approved"
        : proposal.must === "problem"
          ? "the check still finds something that you did not fix"
          : plan && askedIn(log, plan).length > 0 && !run?.waits.includes("contract")
            ? "points are asked here and not settled; propose the contract again once they are"
            : `the author chose to look at each ${name} of this part`;
    return `The ${name} waits for the author: ${why}. End your turn after your reply, because what comes next depends on the author's answer. Plan nothing further in it.`;
  }
  const subparts = proposal.operation === "plan" && plan?.steps.some((step) => step.sub);
  return [
    `You approved this ${name} yourself: the author does not look at each ${name} of this part. Note each decision in it that the author could have made differently with decide, if you have not.`,
    subparts
      ? "Each subpart is planned in a chat of its own by a session of its own, which starts by itself: plan nothing of a subpart here."
      : "",
    run?.paused && run.next !== null
      ? "The author paused this part's planning after the task that ran. End your turn after your reply, and start nothing further."
      : nextIn(log, run?.next ?? null),
  ]
    .filter(Boolean)
    .join(" ");
}

const STANDS = {
  done: (task: RunTask) =>
    task.by === "person" ? "is approved by the author" : "is approved by you",
  waits: () => "proposed, and it waits for the author's approval",
  doing: () => "to work out now",
  held: (task: RunTask) => `waits for ${heldWords(task.held)}`,
  todo: () => "later",
} as const;

// What one need gives the session to read: the contract it plans against, and the shape of the
// code where it needs that.
function needWords(planning: Planning, { on, of }: Need): readonly string[] {
  const name = planning.names.get(on) ?? on;
  const contract = planning.contracts.get(on);
  const shape = planOn(planning.plans, on)?.shape;
  return [
    `- It needs ${NEEDED[of]} “${name}” (${on}).`,
    ...(contract && contract.lines.length > 0
      ? [
          `  The contract of “${name}” ${contract.state === "accepted" ? "is approved" : "is not approved yet"}:`,
          ...contract.lines.map((line) => `    - ${line.text}`),
        ]
      : []),
    ...(of !== "contract" && shape && shape.files.length > 0
      ? [
          `  Its shape of the code ${shape.state === "accepted" ? "is approved" : "is not approved yet"}:`,
          ...shape.files.flatMap((file) => [
            `    ${file.path} (${file.state})`,
            ...file.things.map((thing) => `      ${thing.name}: ${thing.text}`),
          ]),
        ]
      : []),
  ];
}

// On the shape step, where a shape exists: how big it is, how many findings the plan check has,
// and the tool that reads both.
function shapeStands(log: ChatLog, plan: Plan, plans: readonly Plan[]): string[] {
  if (plan.shape.files.length === 0) return [];
  if (stepsOfEvents(visible(log.events), plan.of).turn !== "shape") return [];
  const names = plan.shape.files.reduce((sum, file) => sum + file.things.length, 0);
  const found = planFindings(plan, plans).length;
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [
    `Its shape of the code has ${count(plan.shape.files.length, "file", "files")} and ${count(names, "name", "names")}.`,
    `The plan check has ${count(found, "finding", "findings")} on it. Read the shape and the findings with plan-shape before you change it.`,
  ];
}

// What a turn in a plan's own chat is told at its start: what the plan is of, how its tasks
// stand, what it may build, and what it needs of others with their contracts and shapes.
export function threadNote(log: ChatLog, of: string): string {
  if (isBuildThread(of)) return buildNote(log);
  const planning = planningOf(log.events);
  const plan = planOn(planning.plans, of);
  const run = runOf(planning, of);
  if (!plan || !run) return "";
  const above = plan.parent === null ? null : (planning.names.get(plan.parent) ?? plan.parent);
  const waits = run.waits.map((level) => WAIT_NAMES[level]).join(", ");
  const open = askedIn(log, plan);
  const needs = planning.needs(of);
  return [
    "",
    `This chat is the planning of “${plan.name}” (${of}), ${above === null ? "a part of the project" : `a subpart of “${above}”`}: ${plan.text}`,
    `The author waits to be asked at: ${waits || "nothing, so you approve each one yourself"}. Whatever the author chose, you wait for the author in three cases. One is a question only the author can settle. One is a problem you cannot fix. One is a change to something the author approved.`,
    run.paused
      ? "The author paused this part's planning. Plan nothing further until they resume, and answer what they write."
      : run.next?.level === "questions"
        ? questionsNext(plan.name, of, planning.questions(of))
        : nextIn(log, run.next),
    open.length > 0
      ? `Points asked in this chat and not yet settled: ${open.map((point) => point.id).join(", ")}.`
      : "",
    ...run.tasks.map((task) => `- Its ${NAMES[task.level]}: ${STANDS[task.state](task)}.`),
    plan.contract.lines.length > 0 ? "Its contract as it stands:" : "It has no contract yet.",
    ...plan.contract.lines.map(
      (line, at) =>
        `- line ${at + 1}: ${line.text} (from ${line.from.join(", ") || "none, so yours"})`,
    ),
    ...roundNote(log, plan),
    `It may build the records: ${recordsFor(log, plan).join(", ") || "none"}. Read each with show.`,
    plan.steps.length > 0
      ? `Its steps: ${plan.steps.map((step) => `${step.id} “${step.name}” (${step.sub ? "subpart, " : ""}${step.state})`).join(", ")}.`
      : "It has no steps yet.",
    ...shapeStands(log, plan, planning.plans),
    ...talksSoFar(log.events, of, "shape"),
    ...(needs.length > 0 ? ["What it needs of others:"] : []),
    ...needs.flatMap((need) => needWords(planning, need)),
  ]
    .filter(Boolean)
    .join("\n");
}
