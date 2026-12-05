// The builder of each part as a lane: a bar for each time it built a step, what it asked of the
// author or gave her to look at, and what it waits for while no step of the part can start.
import { type Bar, type Lane, type LaneCall, laneKey } from "../../shared/lanes.ts";
import type { Planning, Run, Step } from "../../shared/plans.ts";
import type { ChatEvent } from "../chats/types.ts";
import { holdLane, holdWords, quoted, stateOf } from "./words.ts";

const ENDS = new Set<Run["kind"]>(["built", "asks", "failed", "stopped", "reopened"]);
const ANSWERS = new Set<Run["kind"]>(["back", "started", "stopped", "reopened", "accepted"]);

// What a builder did in one stretch, as calls: it started, wrote these files, and ended so.
const callsOf = (step: Step, from: Run, end: Run | undefined): LaneCall[] => [
  { at: from.at, tool: "build", target: step.name },
  ...(end && "files" in end
    ? end.files.map((file) => ({ at: end.at, tool: "wrote", target: file }))
    : []),
  ...(end ? [{ at: end.at, tool: end.kind, target: "text" in end ? end.text : "" }] : []),
];

function stepBars(step: Step, looks: boolean, status: string | undefined): Bar[] {
  const bars: Bar[] = [];
  step.runs.forEach((run, index) => {
    const later = step.runs.slice(index + 1);
    if (run.kind === "started") {
      const end = later.find((each) => ENDS.has(each.kind));
      const bar = {
        kind: "work" as const,
        from: run.at,
        to: end?.at ?? null,
        text: end ? step.name : (status ?? `Building ${quoted(step.name)}`),
        calls: callsOf(step, run, end),
        step: step.id,
        run: run.id,
      };
      bars.push(bar);
    }
    const asks = run.kind === "asks" || run.kind === "failed";
    const look = run.kind === "built" && (step.look || looks);
    if (!asks && !look) return;
    const answered = later.find((each) => ANSWERS.has(each.kind));
    bars.push({
      kind: "author",
      from: run.at,
      to: answered?.at ?? null,
      text: asks
        ? `The builder of ${quoted(step.name)} asks you`
        : `${quoted(step.name)} waits for your look`,
      asks: [
        {
          kind: asks ? "asks" : "look",
          step: step.id,
          text: "text" in run && asks ? run.text : step.name,
        },
      ],
    });
  });
  return bars;
}

// When a plan's rows were given the go: from then on its steps could have started.
const goOf = (events: readonly ChatEvent[], of: string) =>
  events.find(
    (event) =>
      event.kind === "call" &&
      event.tool === "answer" &&
      event.accept &&
      events.some(
        (asked) =>
          asked.id === event.proposal &&
          asked.kind === "call" &&
          asked.tool === "propose" &&
          asked.operation === "plan" &&
          asked.value === of,
      ),
  )?.at;

export function builderLanes(
  project: string,
  events: readonly ChatEvent[],
  planning: Planning,
  builds: readonly { readonly step: string; readonly status: string }[],
): Lane[] {
  const parts = [...new Set(planning.plans.map((plan) => plan.part))];
  return parts.flatMap((part): Lane[] => {
    const steps = planning.plans
      .filter((plan) => plan.part === part)
      .flatMap((plan) => plan.steps)
      .filter((step) => !step.sub && step.state !== "draft");
    if (steps.length === 0) return [];
    const looks = planning.waits(part).includes("step");
    const bars = steps.flatMap((step) =>
      stepBars(step, looks, builds.find((each) => each.step === step.id)?.status),
    );
    const moving = steps.some((step) => ["ready", "building"].includes(step.state));
    const waiting = steps.find((step) => step.state === "waits");
    const [hold] = waiting ? planning.holds(waiting.id).build : [];
    if (waiting && !moving && !bars.some((bar) => bar.to === null))
      bars.push({
        kind: "session",
        from: goOf(events, waiting.under) ?? waiting.runs.at(-1)?.at ?? new Date().toISOString(),
        to: null,
        text: hold
          ? holdWords(hold)
          : `Waits for the shape of the code of ${quoted(planning.names.get(waiting.under) ?? "")}`,
        on: hold ? holdLane(project, planning, hold) : laneKey(project, "planning", waiting.under),
      });
    const done = steps.every((step) => step.state === "built");
    return [
      {
        key: laneKey(project, "building", part),
        project,
        kind: "building",
        name: `Builder of ${quoted(planning.names.get(part) ?? part)}`,
        subject: planning.names.get(part) ?? part,
        state: stateOf(bars, done ? "Every step is built" : "Idle"),
        of: part,
        bars,
      },
    ];
  });
}
