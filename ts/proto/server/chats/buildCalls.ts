// The calls of the coordinator of a plan's build: it reads how the steps stand, starts a builder,
// answers a builder, accepts a look where the author lets the build run without her, and passes on
// what it cannot answer.
import {
  type Building,
  buildingOf,
  buildOf,
  isBuildThread,
  passedSteps,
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

// Why the step named in a call cannot be handled as `states` say; null where it can.
function stepFor(building: Building, body: Body, states: readonly string[], asks: string) {
  const step = building.steps.find((each) => each.id === body["step"]);
  if (!step) return { error: "this is not a step of this plan: read the steps with build-steps" };
  if (!states.includes(step.state)) return { error: `${step.name} ${asks}` };
  return { step };
}

// One call of the coordinator; undefined for any other tool.
export function buildCall(
  log: ChatLog,
  body: Body,
  hands: BuildHands,
): Promise<unknown> | undefined {
  const tool = body["tool"];
  if (tool === "talk-ask" && isBuildThread(log.thread) && hands.without(log.project))
    return Promise.resolve(
      refused(
        "this build runs without the author, so no card is raised for her: take the way you would assume, and record it with add as your own decision",
      ),
    );
  if (typeof tool !== "string" || !tool.startsWith("build-")) return undefined;
  const building = buildOfChat(log);
  if (!building)
    return Promise.resolve(refused("the plan of this build has no go on its rows yet"));
  const { project } = log;
  const without = hands.without(project);
  const fail = (found: { error?: string }) =>
    found.error === undefined ? null : refused(found.error);
  switch (tool) {
    case "build-steps":
      return Promise.resolve({ without, ...building });
    case "build-step": {
      const found = stepFor(
        building,
        body,
        ["ready"],
        "is not ready: see what it waits for in build-steps",
      );
      return found.step
        ? hands.build(project, found.step.id).then(() => ({ started: found.step.name }))
        : Promise.resolve(fail(found));
    }
    case "build-answer": {
      const found = stepFor(building, body, ["asks"], "asks nothing now");
      const text = textIn(body, "text");
      if (!found.step) return Promise.resolve(fail(found));
      if (found.step.holder === "you")
        return Promise.resolve(
          refused(`${found.step.name} was passed to the author: she answers it`),
        );
      if (text === "") return Promise.resolve(refused("write your answer in text"));
      return hands.back(project, found.step.id, text).then(() => ({ answered: found.step.name }));
    }
    case "build-accept": {
      const found = stepFor(building, body, ["look"], "waits for no look");
      if (!found.step) return Promise.resolve(fail(found));
      if (!without)
        return Promise.resolve(
          refused(
            `the author looks at it herself: ${found.step.name} waits for her look, since this build does not run without her`,
          ),
        );
      const why = textIn(body, "why");
      if (why === "") return Promise.resolve(refused("say why the step is right in why"));
      return hands.accept(project, found.step.id, why).then(() => ({ accepted: found.step.name }));
    }
    case "build-pass": {
      const found = stepFor(building, body, ["asks"], "asks nothing now");
      const text = textIn(body, "text");
      if (!found.step) return Promise.resolve(fail(found));
      if (text === "") return Promise.resolve(refused("say in text why you cannot answer it"));
      log.put({ kind: "call", by: "session", tool: "build-pass", step: found.step.id, text });
      return Promise.resolve({ passed: found.step.name });
    }
    default:
      return Promise.resolve(refused(`no tool ${tool}`));
  }
}
