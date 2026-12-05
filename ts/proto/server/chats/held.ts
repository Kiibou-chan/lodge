import type { ChatEvent } from "./types.ts";

// The records of a chat that were checked against the person's words, did not come out clean,
// and that she has not confirmed since. Such a record settles no open point yet. The page reads
// the same from the same list (web/screens/chat/checks.ts).
export function heldRecords(events: readonly ChatEvent[]): ReadonlySet<string> {
  const held = new Set<string>();
  for (const event of events) {
    if (event.kind !== "call") continue;
    if (event.tool === "confirm") held.delete(event.record);
    if (event.tool !== "check" || event.of !== "record") continue;
    if (event.outcome === "clean") held.delete(event.about);
    else held.add(event.about);
  }
  return held;
}

// A record that waits for the person after a check: what the check found, and the open point
// that asks her about it, where one does.
export interface Waiting {
  readonly record: string;
  readonly title: string;
  readonly findings: readonly string[];
  readonly asked: string | null;
}
type Found = Omit<Waiting, "asked">;

// The records of a chat that wait for the person, with those the running turn's checks hold and
// the chat's list does not have yet. A record that was replaced waits no longer.
export function waitingRecords(
  events: readonly ChatEvent[],
  running: readonly Found[] = [],
): readonly Waiting[] {
  const held = heldRecords(events);
  const titles = new Map<string, string>();
  const asked = new Map<string, string>();
  const replaced = new Set<string>();
  const found = new Map<string, readonly string[]>();
  for (const event of events) {
    if (event.kind !== "call") continue;
    if (event.tool === "add") {
      titles.set(event.record, event.title);
      if (event.replaces !== undefined) replaced.add(event.replaces);
    }
    if (event.tool === "open-point" && event.about !== undefined) asked.set(event.about, event.id);
    if (event.tool === "check" && event.of === "record")
      found.set(
        event.about,
        event.findings.map((each) => each.text),
      );
  }
  const kept: Found[] = [...held].map((record) => ({
    record,
    title: titles.get(record) ?? "",
    findings: found.get(record) ?? [],
  }));
  const known = new Set(kept.map((each) => each.record));
  return [...kept, ...running.filter((each) => !known.has(each.record))]
    .filter((each) => !replaced.has(each.record))
    .map((each) => ({ ...each, asked: asked.get(each.record) ?? null }));
}

const line = (each: Waiting) =>
  `- ${each.record} “${each.title}”: ${each.findings.join(" ") || "its check could not be run, so the author has to look at the record."}`;
// What a turn is told at its start about the records that wait; empty where none does.
export function waitingNote(events: readonly ChatEvent[]): string {
  const waiting = waitingRecords(events);
  if (waiting.length === 0) return "";
  return [
    "",
    "Records that wait for the author after a check (chat-checks reads every check):",
    ...waiting.map(
      (each) =>
        `${line(each)} ${
          each.asked === null
            ? `Not asked yet: open an open-point with "about": "${each.record}" that asks the author what the finding names, or replace the record so that it says only what the author said.`
            : `Asked in ${each.asked}: once the author has answered, replace the record from their answer, with their answer as the quote.`
        }`,
    ),
  ].join("\n");
}
// Why a reply is not taken yet: the records that wait and that nothing asks her about. Null
// where there is none.
export function unasked(events: readonly ChatEvent[], running: readonly Found[]): string | null {
  const silent = waitingRecords(events, running).filter((each) => each.asked === null);
  if (silent.length === 0) return null;
  return [
    "These records wait for the author after a check, and nothing in the chat asks the author about them. A record that waits is not in force. The author is not told unless a point asks them.",
    ...silent.map(line),
    'For each, do one of two things. Open an open-point with "about": the record\'s ID that asks the author what the finding names, in words they can answer without reading the record. Or replace the record so that it says only what the author said. Where you can do neither, tell the author in your reply. Then send say again.',
  ].join("\n");
}
