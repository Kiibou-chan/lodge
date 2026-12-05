import { openPoints } from "./points.ts";
import { standing } from "./standing.ts";
import type { ChatEvent, Finding } from "./types.ts";

// A part of the roadmap proposal that waits for the person's go and that a check still found
// something about: what it found, and the open point that asks her about it, where one does.
export interface WaitingPart {
  readonly part: string;
  readonly name: string;
  readonly findings: readonly string[];
  readonly asked: string | null;
}

// The findings the waiting proposal carries, and where in the chat's list they were made: those
// of the proposal itself, or of a check she ran on it since.
function carried(events: readonly ChatEvent[]): { at: number; findings: readonly Finding[] } {
  let last: { at: number; findings: readonly Finding[] } = { at: -1, findings: [] };
  events.forEach((event, at) => {
    if (event.kind !== "call") return;
    if (event.tool === "propose" && event.operation === "roadmap")
      last = { at, findings: event.findings ?? [] };
    if (event.tool === "check" && event.of === "roadmap" && event.by === "person")
      last = {
        at,
        findings: event.findings.flatMap(({ part, text }) => (part ? [{ part, text }] : [])),
      };
  });
  return last;
}

// The parts of a chat that wait with a finding. A point asks about a part where it names it as
// "about" and is either still open or was opened after the finding was made.
export function waitingParts(events: readonly ChatEvent[]): readonly WaitingPart[] {
  const { parts, asked: proposed } = standing({ events });
  if (proposed.length === 0) return [];
  const { at, findings } = carried(events);
  const open = new Set(openPoints(events).map((point) => point.id));
  const asked = new Map<string, string>();
  events.forEach((event, index) => {
    if (event.kind !== "call" || event.tool !== "open-point" || event.about === undefined) return;
    if (index > at || open.has(event.id)) asked.set(event.about, event.id);
  });
  return parts
    .filter((part) => proposed.includes(part.id))
    .flatMap((part) => {
      const found = findings.filter((each) => each.part === part.id).map((each) => each.text);
      return found.length === 0
        ? []
        : [{ part: part.id, name: part.name, findings: found, asked: asked.get(part.id) ?? null }];
    });
}

const line = (each: WaitingPart) => `- ${each.part} “${each.name}”: ${each.findings.join(" ")}`;
// What a turn is told at its start about the parts that wait with a finding; empty where none
// does.
export function waitingPartsNote(events: readonly ChatEvent[]): string {
  const waiting = waitingParts(events);
  if (waiting.length === 0) return "";
  return [
    "",
    "Parts of the proposed roadmap that a check still finds something about:",
    ...waiting.map(
      (each) =>
        `${line(each)} ${
          each.asked === null
            ? `Not asked yet: fix the part and propose the roadmap again, or open an open-point with "about": "${each.part}" that asks the author what the finding names.`
            : `Asked in ${each.asked}: once the author has answered, change the part or its records from their answer and propose the roadmap again. Where their answer leaves more to settle, ask the author that.`
        }`,
    ),
  ].join("\n");
}
// Why a reply is not taken yet: the parts that wait with a finding and that nothing asks her
// about. Null where there is none.
export function unaskedParts(events: readonly ChatEvent[]): string | null {
  const silent = waitingParts(events).filter((each) => each.asked === null);
  if (silent.length === 0) return null;
  return [
    "The roadmap is proposed with these findings on its parts, and nothing in the chat asks the author about them. You either fix a finding or put it to the author as a question.",
    ...silent.map(line),
    'For each: where you see a good fix, change the part or its records and propose the roadmap again. Where you see none, or where the author decides, open an open-point with "about": the part\'s ID that asks the author what the finding names, in words they can answer without reading the finding. Where you find the finding wrong, ask the author all the same, and say in the point what speaks against it. Then send say again.',
  ].join("\n");
}
