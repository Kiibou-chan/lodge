// What the coordinator of a plan's build is told at the start of each turn: what happened to its
// steps since its last turn, and how every step stands.

import type { BuildStep } from "../../shared/building.ts";
import { buildOf, isBuildThread, stoppedMerges } from "../../shared/building.ts";
import type { Happened } from "../../shared/buildWake.ts";
import { happenedSince, wakesSince } from "../../shared/buildWake.ts";
import { planningOf } from "../../shared/plans.ts";
import { buildOfChat } from "./buildCalls.ts";
import type { ChatLog } from "./log.ts";

const WHAT: Readonly<Record<Happened["what"], string>> = {
  built: "the builder built it",
  asks: "the builder asks",
  failed: "the builder failed",
  stopped: "the author stopped the builder",
  accepted: "the author looked at it and accepted it",
  "sent back": "the author sent it back to its builder",
};
const said = ({ name, what, text }: Happened) =>
  `- ${name}: ${WHAT[what]}${text === undefined || text === "" ? "" : `: ${text}`}`;

function standing(step: BuildStep): string {
  const holder =
    step.holder === "you"
      ? "the author has its question"
      : step.holder === null
        ? null
        : "you have its question";
  const waits = step.look ? "waits for the author's look" : null;
  const state = step.waitsFor === null ? step.state : `waits for ${step.waitsFor}`;
  const more = [holder, waits].filter((each) => each !== null).join(", ");
  return `- ${step.id}: ${step.name}, ${state}${more === "" ? "" : `, ${more}`}`;
}

// The note of a turn of the build chat; empty where the plan has no build.
export function buildNote(log: ChatLog): string {
  const building = buildOfChat(log);
  if (!building) return "";
  const names = new Map(building.steps.map((step) => [step.id, step.name]));
  const happened = happenedSince(log.events, names, log.turns.at(-1)?.upTo ?? log.events.length);
  const since = log.turns.length === 0 ? [] : happened;
  const merges = stoppedMerges(log.events, planningOf(log.events), building.of);
  return [
    ...(since.length > 0 ? ["Since your last turn:", ...since.map(said), ""] : []),
    `The steps of “${building.name}”, ${building.built} of ${building.total} built:`,
    ...building.steps.map(standing),
    ...(merges.length > 0
      ? [
          "",
          "Merges that stopped, which only the author can settle on the build page:",
          ...merges.map(
            (each) => `- ${each.name}: ${each.outcome}${each.text === "" ? "" : `: ${each.text}`}`,
          ),
        ]
      : []),
  ].join("\n");
}

// What the turn is told of whether the author lets the build run without them.
export const withoutNote = (without: boolean) =>
  without
    ? "\n\nThis build runs without the author. Answer the builders' questions yourself and accept the steps that wait for the author's look. Record each answer with `add` as your own decision, for the author to confirm later. Do not ask the author, because the author is not reading this build: take the way you would have marked as assumed."
    : "\n\nThis build does not run without the author. The author looks at every step that waits for a look. Ask the author with `talk-ask` what you cannot answer.";

// Whether what happened in a build chat since the place `upTo` starts a turn of its coordinator.
export const wakesTurn = (log: ChatLog, upTo: number) =>
  isBuildThread(log.thread) && wakesSince(log.events, buildOf(log.thread) ?? "", upTo);
