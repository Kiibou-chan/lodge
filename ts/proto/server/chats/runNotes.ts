// What a session is told about the planning the author started: at the start of a turn, and
// after each contract, plan, or shape of the code it proposes.
import type { Level } from "../../shared/planCalls.ts";
import { planningOf } from "../../shared/plans.ts";
import { type RunTask, runOf } from "../../shared/run.ts";
import type { ChatLog } from "./log.ts";
import { recordsFor } from "./planning.ts";
import { askedNow } from "./points.ts";
import { standing } from "./standing.ts";
import type { ChatEvent } from "./types.ts";

type Proposal = Extract<ChatEvent, { tool: "propose" }>;
const GATED: readonly string[] = ["contract", "plan", "shape"];
const NAMES = { contract: "contract", plan: "plan", shape: "shape of the code" } as const;
const WAIT_NAMES: Readonly<Record<Level, string>> = {
  contract: "each contract",
  plan: "each plan",
  shape: "each shape of the code",
  step: "every built step",
};

// The open points asked now that belong to a part.
const askedFor = (log: ChatLog, part: string) => {
  const { ofPoint } = standing(log);
  return askedNow(log.events).filter((point) => ofPoint.get(point.id) === part);
};
const partOfProposal = (log: ChatLog, proposal: Proposal) => {
  const planning = planningOf(log.events);
  const row = planning.plans
    .flatMap((plan) => plan.steps)
    .find((each) => each.id === proposal.value);
  return { planning, part: row?.part ?? proposal.value };
};

// Whether the session gives the go for what it proposed here itself: the author did not choose
// to wait at this level, and none of the three cases holds in which it always waits for her.
export function sessionGives(log: ChatLog, proposal: Proposal): boolean {
  if (!GATED.includes(proposal.operation) || proposal.must !== undefined) return false;
  const { planning, part } = partOfProposal(log, proposal);
  if (planning.waits(part).includes(proposal.operation as Level)) return false;
  return proposal.operation !== "contract" || askedFor(log, part).length === 0;
}

const nextWords = (task: RunTask | null) => {
  if (task === null)
    return "Every contract, plan, and shape of the code of this part has its go. The author starts the building on the roadmap. End your turn after your reply.";
  const thing = `“${task.name}” (${task.of})`;
  if (task.level === "contract")
    return `Next is the contract of ${thing}: read it against the records, tighten it with contract where it is rough, ask what only the author can settle, and propose it.`;
  if (task.level === "plan")
    return `Next is the plan of ${thing}: name its rows with step, "of": "${task.of}", write the contract of each subpart, and propose the plan.`;
  return `Next is the shape of the code for ${thing}: write it with shape and propose it.`;
};

// What the session is told once it has proposed a contract, a plan, or a shape of the code.
// `given` says whether the go was its own.
export function afterProposal(log: ChatLog, proposal: Proposal, given: boolean): string {
  const { planning, part } = partOfProposal(log, proposal);
  const run = runOf(planning, part);
  const name = NAMES[proposal.operation as keyof typeof NAMES];
  if (!given) {
    const why =
      proposal.must === "change"
        ? "it changes something she accepted"
        : proposal.must === "problem"
          ? "the check still finds something that you did not fix"
          : askedFor(log, part).length > 0 && !planning.waits(part).includes("contract")
            ? "points of the part are asked and not settled; propose the contract again once they are"
            : `she chose to look at each ${name} of this part`;
    return `The ${name} waits for the author: ${why}. End your turn after your reply, and plan nothing further of this part in it.`;
  }
  const paused = run?.paused === true;
  return [
    `You gave the go for this ${name} yourself: the author does not look at each ${name} of this part. Note each decision in it that she could have made differently with decide, if you have not.`,
    paused && run?.next != null
      ? "The author paused this part's planning after the task that ran: end your turn after your reply, and start nothing further."
      : nextWords(run?.next ?? null),
  ].join(" ");
}

const STANDS = {
  done: (task: RunTask) => (task.by === "person" ? "has her go" : "has your go"),
  waits: () => "proposed, and it waits for her go",
  doing: () => "to work out now",
  todo: () => "later",
} as const;
// What a turn is told at its start about the parts whose planning the author started; empty where
// there is none.
export function planningNote(log: ChatLog): string {
  const planning = planningOf(log.events);
  const roots = planning.plans.filter((plan) => plan.parent === null && plan.state !== "built");
  if (roots.length === 0) return "";
  return [
    "",
    "Parts whose planning the author started:",
    ...roots.flatMap((root) => {
      const run = runOf(planning, root.part);
      if (!run) return [];
      const open = askedFor(log, root.part);
      const waits = run.waits.map((level) => WAIT_NAMES[level]).join(", ");
      const plans = planning.plans.filter((plan) => plan.part === root.part);
      return [
        `- Part ${root.part} “${root.name}”. She waits to be asked at: ${waits || "nothing, so you give each go yourself"}. Whatever she chose, you wait for her with a question only she can settle, with a problem you cannot fix, and with a change to something she accepted.`,
        run.paused
          ? "  She paused this part's planning: plan nothing further of it until she resumes, and answer what she writes."
          : `  ${nextWords(run.next)}`,
        open.length > 0 ? `  Asked now for it: ${open.map((point) => point.id).join(", ")}.` : "",
        ...run.tasks.map(
          (task) =>
            `  ${"  ".repeat(task.depth)}${NAMES[task.level]} of “${task.name}” (${task.of}): ${STANDS[task.state](task)}.`,
        ),
        ...plans.map((plan) =>
          [
            `  Plan of “${plan.name}” (${plan.of}) may build the records: ${recordsFor(log, plan).join(", ") || "none"}.`,
            plan.steps.length > 0
              ? `Its rows: ${plan.steps.map((step) => `${step.id} “${step.name}” (${step.sub ? "subpart, " : ""}${step.state})`).join(", ")}.`
              : "It has no rows yet.",
          ].join(" "),
        ),
      ].filter(Boolean);
    }),
  ].join("\n");
}
