// What waits for the author in one project's chats and builds: the open points of each chat, the
// detail questions that wait for her sort, and of each step its builder's question, the findings
// and choices of its latest build, and her look.
import type { Waiting } from "../../shared/build.ts";
import { buildStarted, buildThread, passedSteps } from "../../shared/building.ts";
import { latestBuild, waitsForLook } from "../../shared/latestBuild.ts";
import type { PartWait, PartWaitWhat } from "../../shared/partWaits.ts";
import { isCall } from "../../shared/planCalls.ts";
import { type Plan, type Planning, planningOf, type Step } from "../../shared/plans.ts";
import { visible } from "../../shared/takeback.ts";
import { talkOf } from "../../shared/talk.ts";
import { inThread } from "../chats/log.ts";
import type { ChatEvent } from "../chats/types.ts";
import { askedIn } from "../lanes/asks.ts";
import { quoted } from "../lanes/words.ts";

const BY = "claude-code";

interface Place {
  readonly plan: Plan | null;
  readonly build: PartWait["build"];
}
type Made = Omit<PartWait, "project" | "about" | "plan" | "build" | "kind">;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// "2 findings and 1 choice", naming only the kinds there are.
function waitingWords(waiting: readonly Waiting[]): string {
  const findings = waiting.filter((each) => each.kind === "finding").length;
  const choices = waiting.length - findings;
  const said = [
    findings > 0 ? plural(findings, "finding", "findings") : null,
    choices > 0 ? plural(choices, "choice", "choices") : null,
  ].filter((each) => each !== null);
  return said.join(" and ");
}

// The steps that wait for the author, with the build each one's page shows.
export function stepsToRead(planning: Planning): readonly { step: Step; run: string }[] {
  return planning.plans.flatMap((plan) =>
    plan.steps.flatMap((step) => {
      const run = latestBuild(step);
      return !step.sub && run !== null && (step.state === "look" || step.state === "asks")
        ? [{ step, run }]
        : [];
    }),
  );
}

// `hers`: the coordinator passed the step's question on to her. `without`: the build runs without
// her, so no look is hers.
function stepWaits(
  planning: Planning,
  step: Step,
  waiting: readonly Waiting[],
  hers: boolean,
  without: boolean,
): readonly Made[] {
  const last = step.runs.at(-1);
  const at = last?.at ?? "";
  const name = quoted(step.name);
  const made = (what: PartWaitWhat, question: string): Made => ({
    what,
    id: `${what}-${step.id}`,
    question,
    options: [],
    task: null,
    by: BY,
    at,
    answers: [],
  });
  if (step.state === "asks")
    return last?.kind === "asks" && hers ? [made("asks", `The builder of ${name} asks you`)] : [];
  return [
    ...(waiting.length > 0
      ? [
          made(
            "findings",
            `${waitingWords(waiting)} in the build of ${name} ${waiting.length === 1 ? "waits" : "wait"} for you`,
          ),
        ]
      : []),
    ...(waitsForLook(planning, step) && !without
      ? [made("look", `${name} waits for your look`)]
      : []),
  ];
}

// Every item that waits in the project. `waitingOf` gives what of a build waits for the author,
// for each run `stepsToRead` names.
export function partWaitsIn(
  project: string,
  all: readonly ChatEvent[],
  waitingOf: ReadonlyMap<string, readonly Waiting[]>,
  without: boolean,
): readonly PartWait[] {
  const events = visible(all);
  const planning = planningOf(events);
  const placed = (made: Made, { plan, build }: Place): PartWait => ({
    ...made,
    kind: "part",
    project,
    about: plan ? { id: plan.of, title: planning.names.get(plan.of) ?? plan.name } : null,
    plan: plan?.of ?? null,
    build,
  });
  const planOf = (of: string | null) =>
    of === null ? null : (planning.plans.find((plan) => plan.of === of) ?? null);
  const threads = [null, ...planning.plans.map((plan) => plan.of)];
  const points = threads.flatMap((thread) =>
    askedIn(
      events.filter((event) => inThread(event, thread)),
      events,
    ).flatMap(({ from, to, ask }) =>
      to === null && ask.kind === "point"
        ? [
            placed(
              {
                what: "point",
                id: `point-${ask.id}`,
                question: ask.text,
                options: [],
                task: null,
                by: BY,
                at: from,
                answers: [],
              },
              { plan: planOf(thread), build: null },
            ),
          ]
        : [],
    ),
  );
  const questions = planning.plans.flatMap((plan) => {
    if (planning.questions(plan.of).stage !== "sorting") return [];
    const ready = events.findLast(
      (event) => isCall(event, "questions-ready") && event.of === plan.of,
    );
    const name = quoted(planning.names.get(plan.of) ?? plan.name);
    return [
      placed(
        {
          what: "questions",
          id: `questions-${plan.of}`,
          question: `The detail questions of ${name} wait for you to sort and confirm them`,
          options: [],
          task: null,
          by: BY,
          at: ready?.at ?? "",
          answers: [],
        },
        { plan, build: null },
      ),
    ];
  });
  const passed = passedSteps(events);
  const steps = stepsToRead(planning).flatMap(({ step, run }) =>
    stepWaits(planning, step, waitingOf.get(run) ?? [], passed.has(step.id), without).map((made) =>
      placed(made, { plan: planOf(step.under), build: { step: step.id, run } }),
    ),
  );
  const cards = planning.plans.flatMap((plan) =>
    buildStarted(events, plan.of)
      ? talkOf(events, buildThread(plan.of), "build").asked.flatMap((ask) =>
          ask.reply === null && !ask.withdrawn
            ? [
                placed(
                  {
                    what: "card",
                    id: `card-${ask.id}`,
                    question: ask.text,
                    options: [],
                    task: null,
                    by: BY,
                    at: events.find((event) => event.id === ask.id)?.at ?? "",
                    answers: [],
                  },
                  { plan, build: null },
                ),
              ]
            : [],
        )
      : [],
  );
  return [...points, ...questions, ...steps, ...cards];
}
