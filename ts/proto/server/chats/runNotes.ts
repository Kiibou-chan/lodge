// What the session of a plan's own chat is told about the planning: at the start of a turn, and
// after each contract, plan, or shape of the code it proposes.
import { isBuildThread } from "../../shared/building.ts";
import type { Level, Need } from "../../shared/planCalls.ts";
import { type Hold, type Planning, planningOf, planOn } from "../../shared/plans.ts";
import { type RunTask, runOf } from "../../shared/run.ts";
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

// Whether the session gives the go for what it proposed here itself: the author did not choose
// to wait at this level, and none of the three cases holds in which it always waits for her.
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
    return "The contract, the plan, and the shape of the code here have their go. End your turn after your reply.";
  const thing = `“${task.name}” (${task.of})`;
  if (task.state === "held")
    return `The ${NAMES[task.level]} of ${thing} waits for something it needs that is not there yet: ${heldWords(task.held)}. End your turn after your reply; this chat goes on by itself once that is there.`;
  if (task.level === "contract")
    return `Next is the contract of ${thing}: read it against the records, tighten it with contract where it is rough, ask what only the author can settle, and propose it.`;
  if (task.level === "plan")
    return `Next is the plan of ${thing}: name its rows with step, "of": "${task.of}", each with the contract lines it works on and what it needs of other rows and parts, write the contract of each subpart, and propose the plan.`;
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
// `given` says whether the go was its own.
export function afterProposal(log: ChatLog, proposal: Proposal, given: boolean): string {
  const { planning, plan } = planOfProposal(log, proposal);
  const run = plan ? runOf(planning, plan.of) : null;
  const name = NAMES[proposal.operation as keyof typeof NAMES];
  if (!given) {
    const why =
      proposal.must === "change"
        ? "it changes something she accepted"
        : proposal.must === "problem"
          ? "the check still finds something that you did not fix"
          : plan && askedIn(log, plan).length > 0 && !run?.waits.includes("contract")
            ? "points are asked here and not settled; propose the contract again once they are"
            : `she chose to look at each ${name} of this part`;
    return `The ${name} waits for the author: ${why}. End your turn after your reply, and plan nothing further in it.`;
  }
  const subparts = proposal.operation === "plan" && plan?.steps.some((step) => step.sub);
  return [
    `You gave the go for this ${name} yourself: the author does not look at each ${name} of this part. Note each decision in it that she could have made differently with decide, if you have not.`,
    subparts
      ? "Each subpart is planned in a chat of its own by a session of its own, which starts by itself: plan nothing of a subpart here."
      : "",
    run?.paused && run.next !== null
      ? "The author paused this part's planning after the task that ran: end your turn after your reply, and start nothing further."
      : nextIn(log, run?.next ?? null),
  ]
    .filter(Boolean)
    .join(" ");
}

const STANDS = {
  done: (task: RunTask) => (task.by === "person" ? "has her go" : "has your go"),
  waits: () => "proposed, and it waits for her go",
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
          `  The contract of “${name}” ${contract.state === "accepted" ? "has its go" : "has no go yet"}:`,
          ...contract.lines.map((line) => `    - ${line.text}`),
        ]
      : []),
    ...(of !== "contract" && shape && shape.files.length > 0
      ? [
          `  Its shape of the code ${shape.state === "accepted" ? "has its go" : "has no go yet"}:`,
          ...shape.files.flatMap((file) => [
            `    ${file.path} (${file.state})`,
            ...file.things.map((thing) => `      ${thing.name}: ${thing.text}`),
          ]),
        ]
      : []),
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
    `The author waits to be asked at: ${waits || "nothing, so you give each go yourself"}. Whatever she chose, you wait for her with a question only she can settle, with a problem you cannot fix, and with a change to something she accepted.`,
    run.paused
      ? "She paused this part's planning: plan nothing further until she resumes, and answer what she writes."
      : run.next?.level === "questions"
        ? questionsNext(plan.name, of, planning.questions(of))
        : nextIn(log, run.next),
    open.length > 0 ? `Asked now here: ${open.map((point) => point.id).join(", ")}.` : "",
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
    ...talksSoFar(log.events, of, "shape"),
    ...(needs.length > 0 ? ["What it needs of others:"] : []),
    ...needs.flatMap((need) => needWords(planning, need)),
  ]
    .filter(Boolean)
    .join("\n");
}
