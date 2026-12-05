// The calls of the coordinator of a plan's build: it reads how the steps stand, starts a builder,
// answers a builder, accepts a look where the author lets the build run without her, and passes on
// what it cannot answer.
import {
  type Building,
  type BuildStep,
  buildingOf,
  buildOf,
  isBuildThread,
  passedSteps,
  stoppedMerges,
} from "../../shared/building.ts";
import { planningOf } from "../../shared/plans.ts";
import type { ChatLog } from "./log.ts";

type Body = Readonly<Record<string, unknown>>;
// What a coordinator's call does in the build of the project, which the build desk carries out.
export interface BuildHands {
  readonly build: (project: string, step: string) => Promise<void>;
  // Sends a step back to its builder with the coordinator's words, as the author does.
  readonly back: (project: string, step: string, text: string) => Promise<void>;
  readonly accept: (project: string, step: string, why: string) => Promise<void>;
  // Whether the build of the project runs without the author.
  readonly without: (project: string) => boolean;
}

const textIn = (body: Body, name: string) => {
  const value = body[name];
  return typeof value === "string" ? value.trim() : "";
};
const refused = (error: string) => ({ error });

// The build of the plan this chat builds, as the page and the coordinator both read it.
export function buildOfChat(log: ChatLog): Building | null {
  const of = buildOf(log.thread);
  return of === null ? null : buildingOf(planningOf(log.events), of, passedSteps(log.events));
}

// Why the step named in a call cannot be handled as `states` say; the step where it can.
function stepFor(building: Building, body: Body, states: readonly string[], refusal: string) {
  const step = building.steps.find((each) => each.id === body["step"]);
  if (!step)
    return { error: "This is not a step of this plan. Read the steps with `build-steps`." };
  if (!states.includes(step.state)) return { error: refusal };
  return { step };
}

const WITHOUT_REFUSAL =
  "This build runs without the author, so you cannot ask the author. Take the way you would have assumed, and record it with `add` as your own decision.";

// One call of the coordinator; undefined for any other tool.
export function buildCall(
  log: ChatLog,
  body: Body,
  hands: BuildHands,
): Promise<unknown> | undefined {
  const tool = body["tool"];
  if (tool === "talk-ask" && isBuildThread(log.thread) && hands.without(log.project))
    return Promise.resolve(refused(WITHOUT_REFUSAL));
  if (typeof tool !== "string" || !tool.startsWith("build-")) return undefined;
  const building = buildOfChat(log);
  if (!building)
    return Promise.resolve(
      refused(
        "The steps of this plan are not approved yet, so there is nothing to build. Tell the author.",
      ),
    );
  const { project } = log;
  const without = hands.without(project);
  const fail = (found: { error?: string }) =>
    found.error === undefined ? null : refused(found.error);
  const named = (found: { step?: BuildStep }) => found.step?.name ?? "";
  switch (tool) {
    case "build-steps":
      return Promise.resolve({
        without,
        ...building,
        merges: stoppedMerges(log.events, planningOf(log.events), building.of),
      });
    case "build-step": {
      const step = building.steps.find((each) => each.id === body["step"]);
      const found = stepFor(
        building,
        body,
        ["ready"],
        `${step?.name ?? "This step"} is not ready.${step?.waitsFor ? ` It waits for ${step.waitsFor}.` : " Read `build-steps` to see why."}`,
      );
      return found.step
        ? hands.build(project, found.step.id).then(() => ({ started: found.step.name }))
        : Promise.resolve(fail(found));
    }
    case "build-answer": {
      const found = stepFor(
        building,
        body,
        ["asks", "look", "built", "ready"],
        "This step has no question and does not wait for a look. Start it with `build-step` once it is ready.",
      );
      if (!found.step) return Promise.resolve(fail(found));
      const step = found.step;
      if (step.state === "ready" && step.runs === 0)
        return Promise.resolve(
          refused(`${step.name} has not been built yet. Start it with \`build-step\`.`),
        );
      if (step.holder === "you")
        return Promise.resolve(
          refused(
            `${step.name} was passed to the author, who answers it. Do not answer it yourself; the answer arrives in a later turn.`,
          ),
        );
      const text = textIn(body, "text");
      if (text === "")
        return Promise.resolve(refused("`build-answer` needs your answer in `text`."));
      return hands.back(project, step.id, text).then(() => ({ answered: step.name }));
    }
    case "build-accept": {
      const found = stepFor(building, body, ["look"], "This step does not wait for a look.");
      if (!found.step) return Promise.resolve(fail(found));
      if (!without)
        return Promise.resolve(
          refused(
            `${named(found)} waits for the author's look, because this build does not run without the author. Do not accept it; say in your reply that it waits for the author.`,
          ),
        );
      const why = textIn(body, "why");
      if (why === "") return Promise.resolve(refused("`build-accept` needs the reason in `why`."));
      return hands.accept(project, found.step.id, why).then(() => ({ accepted: found.step.name }));
    }
    case "build-pass": {
      if (without) return Promise.resolve(refused(WITHOUT_REFUSAL));
      const found = stepFor(
        building,
        body,
        ["asks"],
        "This step has no question from its builder now.",
      );
      const text = textIn(body, "text");
      if (!found.step) return Promise.resolve(fail(found));
      if (text === "")
        return Promise.resolve(
          refused("`build-pass` needs the reason you cannot answer in `text`."),
        );
      log.put({ kind: "call", by: "session", tool: "build-pass", step: found.step.id, text });
      return Promise.resolve({ passed: found.step.name });
    }
    default:
      return Promise.resolve(
        refused(
          `There is no tool called ${tool} in a build chat. Use \`build-steps\`, \`build-step\`, \`build-answer\`, \`build-accept\`, \`build-pass\`, or \`talk-ask\`.`,
        ),
      );
  }
}
