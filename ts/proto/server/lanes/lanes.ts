// The lanes of one project, worked out from its chat's list of events and what runs now.
import { type Bar, type Lane, type LaneCall, laneKey } from "../../shared/lanes.ts";
import type { Planning } from "../../shared/plans.ts";
import { planningOf } from "../../shared/plans.ts";
import { visible } from "../../shared/takeback.ts";
import { startsTurn } from "../chats/instead.ts";
import { inThread } from "../chats/log.ts";
import type { ChatEvent } from "../chats/types.ts";
import { askedIn, authorBars } from "./asks.ts";
import { builderLanes } from "./builders.ts";
import { holdLane, holdWords, quoted, stateOf } from "./words.ts";

// What runs in a project now: the chats in which a turn runs, with when it started and what it
// is doing.
export interface Running {
  readonly chats: readonly {
    readonly thread: string | null;
    readonly since: string;
    readonly status: string;
  }[];
  readonly builds: readonly { readonly step: string; readonly status: string }[];
}
// The calls that are not work of the turn they are in: its end, and the checks and builders,
// which have lanes of their own.
const NOT_WORK = new Set(["ran", "check", "build", "built", "merge"]);

const callOf = (event: ChatEvent): LaneCall | null => {
  if (event.kind !== "call" || event.by !== "session" || NOT_WORK.has(event.tool)) return null;
  const named = event as unknown as Record<string, unknown>;
  const target = ["title", "name", "text", "what"]
    .map((key) => named[key])
    .find((value) => typeof value === "string");
  return { at: event.at, tool: event.tool, target: typeof target === "string" ? target : "" };
};

// The turns a chat's session took, each from its start to its `ran`, and the one that runs.
function workBars(own: readonly ChatEvent[], running: Running["chats"][number] | undefined) {
  const bars: Bar[] = [];
  let begun: string | null = null;
  let calls: LaneCall[] = [];
  for (const event of own) {
    if (event.kind === "call" && event.tool === "ran") {
      const from = event.started ?? begun ?? event.at;
      bars.push({ kind: "work", from, to: event.at, text: "Worked", calls });
      begun = null;
      calls = [];
      continue;
    }
    if (startsTurn(event)) begun ??= event.at;
    const call = callOf(event);
    if (call) calls.push(call);
  }
  if (running)
    bars.push({
      kind: "work",
      from: running.since,
      to: null,
      text: running.status,
      calls: calls.filter((call) => call.at >= running.since),
    });
  return bars;
}

// A chat's lane: the project's own, or a plan's.
function chatLane(
  project: string,
  events: readonly ChatEvent[],
  planning: Planning,
  thread: string | null,
  running: Running,
): Lane {
  const own = events.filter((event) => inThread(event, thread));
  const bars: Bar[] = [
    ...workBars(
      own,
      running.chats.find((each) => each.thread === thread),
    ),
    ...authorBars(askedIn(own, events)),
  ];
  const plan = planning.plans.find((each) => each.of === thread);
  const holds = plan ? [...plan.holds.plan, ...plan.holds.shape] : [];
  const [hold] = holds;
  if (plan?.state === "planning" && hold && !bars.some((bar) => bar.to === null))
    bars.push({
      kind: "session",
      from: own.at(-1)?.at ?? new Date().toISOString(),
      to: null,
      text: holdWords(hold),
      on: holdLane(project, planning, hold),
    });
  const idle = plan?.state === "built" ? "Every row is built" : "Idle";
  const subject =
    thread === null ? "Project chat" : (planning.names.get(thread) ?? plan?.name ?? thread);
  return {
    key: laneKey(project, thread === null ? "chat" : "planning", thread),
    project,
    kind: thread === null ? "chat" : "planning",
    name: thread === null ? "Project chat" : `Planning of ${quoted(subject)}`,
    subject,
    state: stateOf(bars, idle),
    of: thread,
    bars,
  };
}

const CHECKED: Readonly<Record<string, string>> = {
  record: "Check of a record",
  point: "Check of a question",
  reply: "Check of a reply",
  roadmap: "Check of the roadmap",
  assumed: "Check of what the session assumed",
};
function checkLane(project: string, events: readonly ChatEvent[]): Lane | null {
  const bars: Bar[] = events.flatMap((event): Bar[] => {
    if (event.kind !== "call" || event.tool !== "check") return [];
    const found = event.findings.length;
    const outcome =
      event.outcome === "failed"
        ? "could not run"
        : found === 0
          ? "found nothing"
          : `found ${found === 1 ? "1 thing" : `${found} things`}`;
    return [
      {
        kind: "work",
        from: event.at,
        to: event.at,
        text: `${CHECKED[event.of] ?? "Check"}: ${outcome}`,
        calls: [],
      },
    ];
  });
  if (bars.length === 0) return null;
  const key = laneKey(project, "checks", null);
  return {
    key,
    project,
    kind: "checks",
    name: "Checks",
    subject: "Checks",
    state: stateOf([], "Idle"),
    of: null,
    bars,
  };
}

// Every lane of a project: its chat, each plan's chat, each part's builder, and the checks.
export function lanesOf(project: string, all: readonly ChatEvent[], running: Running): Lane[] {
  const events = visible(all);
  const planning = planningOf(events);
  const threads = [
    ...new Set(events.flatMap((event) => (event.thread === undefined ? [] : [event.thread]))),
  ];
  const checks = checkLane(project, events);
  return [
    chatLane(project, events, planning, null, running),
    ...threads.map((thread) => chatLane(project, events, planning, thread, running)),
    ...builderLanes(project, events, planning, running.builds),
    ...(checks ? [checks] : []),
  ];
}
