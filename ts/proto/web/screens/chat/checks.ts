import type { ChatEvent, Verdict } from "../../api/chat.ts";

// One run of the roadmap's check.
export interface CheckRun extends Verdict {
  readonly id: string;
  readonly at: string;
  // person: she had it run again.
  readonly by: "person" | "session";
}
// What the checks of a chat come to, as its list of calls gives it.
interface Checks {
  // The records whose check against the person's words did not come out clean, and that she
  // has not confirmed since. Such a record settles no open point yet. The server reads the same
  // from the same list (server/chats/held.ts).
  readonly ofRecord: ReadonlyMap<string, Verdict>;
  // What a check found a person who uses the project would notice in a record the session
  // concluded itself.
  readonly ofAssumed: ReadonlyMap<string, readonly string[]>;
  // What a check found about an open point.
  readonly ofPoint: ReadonlyMap<string, readonly string[]>;
  // The runs of the roadmap's check, by the proposal they led to or looked at.
  readonly ofProposal: ReadonlyMap<string, readonly CheckRun[]>;
  // How many changes each waiting roadmap proposal took since its last check.
  readonly changed: ReadonlyMap<string, number>;
}
// The calls that change the roadmap's parts, and with them what a waiting proposal asks the go
// for.
export const CHANGES: readonly string[] = [
  "place",
  "share",
  "part-edit",
  "part-move",
  "part",
  "parts-withdraw",
];

export function checksOf(events: readonly ChatEvent[]): Checks {
  const ofRecord = new Map<string, Verdict>();
  const ofPoint = new Map<string, readonly string[]>();
  const ofAssumed = new Map<string, readonly string[]>();
  const ofProposal = new Map<string, CheckRun[]>();
  const changed = new Map<string, number>();
  // The runs before a proposal was made, and the roadmap proposal that waits.
  let early: CheckRun[] = [];
  let waits: string | null = null;
  for (const event of events) {
    if (event.kind !== "call") continue;
    const { id, at } = event;
    switch (event.tool) {
      case "confirm":
        ofRecord.delete(event.record);
        break;
      case "propose":
        if (event.operation !== "roadmap") break;
        ofProposal.set(id, early);
        early = [];
        waits = id;
        break;
      case "answer":
        if (event.proposal === waits) waits = null;
        break;
      case "reopen":
        waits = event.proposal;
        break;
      case "check": {
        const { outcome, findings } = event;
        if (event.of === "record") {
          if (outcome === "clean") ofRecord.delete(event.about);
          else ofRecord.set(event.about, { outcome, findings });
        } else if (event.of === "assumed")
          ofAssumed.set(
            event.about,
            findings.map((each) => each.text),
          );
        else if (event.of === "point")
          ofPoint.set(
            event.about,
            findings.map((each) => each.text),
          );
        else if (event.of === "roadmap") {
          const run = { id, at, by: event.by, outcome, findings };
          if (event.about === "") early.push(run);
          else {
            ofProposal.set(event.about, [...(ofProposal.get(event.about) ?? []), run]);
            changed.delete(event.about);
          }
        }
        break;
      }
      default:
        if (
          waits !== null &&
          (CHANGES.includes(event.tool) || (event.tool === "add" && event.part))
        )
          changed.set(waits, (changed.get(waits) ?? 0) + 1);
    }
  }
  return { ofRecord, ofAssumed, ofPoint, ofProposal, changed };
}
