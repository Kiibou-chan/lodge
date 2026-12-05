// What the coordinator of a plan's build is told at the start of each turn: what happened to its
// steps since its last turn, and how every step stands.

import type { BuildStep } from "../../shared/building.ts";
import type { Happened } from "../../shared/buildWake.ts";
import { happenedSince } from "../../shared/buildWake.ts";
import { buildOfChat } from "./buildCalls.ts";
import type { ChatLog } from "./log.ts";

const WHAT: Readonly<Record<Happened["what"], string>> = {
  built: "the builder built it",
  asks: "the builder asks",
  failed: "the builder failed",
  stopped: "the author stopped the builder",
  accepted: "the author looked at it and accepted it",
  "sent back": "the author sent it back",
};
const said = ({ name, what, text }: Happened) =>
  `- ${name}: ${WHAT[what]}${text === undefined || text === "" ? "" : `: ${text}`}`;

function standing(step: BuildStep): string {
  const holder =
    step.holder === "you" ? "held by the author" : step.holder === null ? null : "held by you";
  const waits = step.look ? "waits for the author's look" : null;
  const more = [holder, waits, step.waitsFor === null ? null : `for ${step.waitsFor}`]
    .filter((each) => each !== null)
    .join(", ");
  return `- ${step.id}: ${step.name}, ${step.state === "asks" ? "asks" : step.state}${more === "" ? "" : `, ${more}`}`;
}

// The note of a turn of the build chat; empty where the plan has no build.
export function buildNote(log: ChatLog): string {
  const building = buildOfChat(log);
  if (!building) return "";
  const names = new Map(building.steps.map((step) => [step.id, step.name]));
  const happened = happenedSince(log.events, names, log.turns.at(-1)?.upTo ?? log.events.length);
  const since = log.turns.length === 0 ? [] : happened;
  return [
    ...(since.length > 0 ? ["Since your last turn:", ...since.map(said), ""] : []),
    `The steps of “${building.name}”, ${building.built} of ${building.total} built:`,
    ...building.steps.map(standing),
  ].join("\n");
}

// What the turn is told of whether the author lets the build run without her.
export const withoutNote = (without: boolean) =>
  without
    ? "\n\nThis build runs without the author: answer the builders' questions yourself, accept the steps that wait for a look yourself, and record each such answer with add as your own decision for her to confirm later. Do not ask her."
    : "\n\nThis build does not run without the author: she looks at every step that waits for a look, and you ask her with talk-ask what you cannot answer.";
