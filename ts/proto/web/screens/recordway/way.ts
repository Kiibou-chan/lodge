// One record's way, read from the chat's list and the words the store keeps for it: the author's
// words it was made from, the record as first written, each change since, and what it backs now.
import { planningOf, stepsOf } from "../../../shared/plans.ts";
import type { ChatEvent } from "../../api/chat.ts";

type Added = Extract<ChatEvent, { tool: "add" }>;
type Who = "person" | "session";
// words: her words, as the chat holds the message; `found` is false where only the store keeps
// them. first: the record as first written. change: what happened to it since, by whom.
export type Station =
  | {
      readonly kind: "words";
      readonly text: string;
      readonly at: string | null;
      readonly found: boolean;
    }
  | { readonly kind: "no-words" }
  | {
      readonly kind: "first";
      readonly title: string;
      readonly text: string;
      readonly at: string;
      readonly instead: string | null;
    }
  | { readonly kind: "not-kept" }
  | {
      readonly kind: "change";
      readonly text: string;
      readonly by: Who;
      readonly fromAnswer: boolean;
      readonly at: string;
      readonly record: string | null;
    };
export interface Way {
  readonly stations: readonly Station[];
  // The contract lines and the rows it backs now, in words.
  readonly backs: readonly string[];
}

const addsIn = (events: readonly ChatEvent[]) =>
  events.filter((event): event is Added => event.kind === "call" && event.tool === "add");
// What contract lines and rows name the record by: its own ID, or its entry's within a decision
// that made several.
function keysOf(adds: readonly Added[], id: string): readonly string[] {
  const keys = new Set([id]);
  for (const add of adds) {
    if (add.record === id && add.entries) for (const entry of add.entries) keys.add(entry.id);
    if (add.entry === id && !add.entries) keys.add(add.record);
  }
  return [...keys];
}
const makes = (add: Added, keys: readonly string[]) =>
  keys.includes(add.record) || (add.entries ?? []).some((entry) => keys.includes(entry.id));

// Where her words stand in the chat: a message of hers, or an answer of hers, that holds them.
function wordsIn(events: readonly ChatEvent[], quote: string): ChatEvent | undefined {
  const wanted = quote.trim();
  return events.find(
    (event) =>
      event.by === "person" &&
      ((event.kind === "message" && event.text.includes(wanted)) ||
        (event.kind === "call" &&
          event.tool === "respond" &&
          event.answers.some((answer) => answer.text.includes(wanted)))),
  );
}

export function wayOf(events: readonly ChatEvent[], id: string, quote: string | null): Way {
  const adds = addsIn(events);
  const keys = keysOf(adds, id);
  const first = adds.find((add) => makes(add, keys) || add.entry === id);
  const stations: Station[] = [];
  const said = quote === null ? undefined : wordsIn(events, quote);
  if (quote !== null)
    stations.push({
      kind: "words",
      text: said?.kind === "message" ? said.text : quote,
      at: said?.at ?? null,
      found: said !== undefined,
    });
  else if (first?.basis !== "said") stations.push({ kind: "no-words" });
  if (first) {
    const one = first.entries?.find((entry) => keys.includes(entry.id));
    stations.push({
      kind: "first",
      title: one?.title ?? first.title,
      text: one?.text ?? first.text ?? "",
      at: first.at,
      instead: first.replaces ?? null,
    });
  } else stations.push({ kind: "not-kept" });
  const record = first?.record;
  const since = first === undefined ? events : events.slice(events.indexOf(first) + 1);
  for (const event of since) {
    if (event.kind !== "call") continue;
    const change = (text: string, by: Who, fromAnswer: boolean, made: string | null) =>
      stations.push({ kind: "change", text, by, fromAnswer, at: event.at, record: made });
    if (event.tool === "add") {
      const answer = (event.settles ?? []).length > 0;
      if (record !== undefined && event.replaces === record)
        change(`Replaced by “${event.title}”`, "session", answer, event.record);
      else if (keys.some((key) => event.extends === key || event.merges?.includes(key)))
        change(`Taken over by “${event.title}”`, "session", answer, event.record);
      else if (first && event.entry === first.entry && !event.entries)
        change(`The entry rewritten as “${event.title}”`, "session", answer, event.record);
    } else if (event.tool === "confirm" && keys.includes(event.record))
      change("Confirmed as yours", "person", false, null);
    else if (event.tool === "ask" && keys.includes(event.ref))
      change(`Asked about: ${event.text}`, "person", false, null);
    else if (event.tool === "reply" && keys.includes(event.ref))
      change(`Answered in its thread: ${event.text}`, event.by, false, null);
  }
  return { stations, backs: backsOf(events, keys) };
}

function backsOf(events: readonly ChatEvent[], keys: readonly string[]): readonly string[] {
  const planning = planningOf(events);
  const lines = [...planning.contracts].flatMap(([of, contract]) =>
    contract.lines.flatMap((line, at) =>
      line.from.some((key) => keys.includes(key))
        ? [`Line ${at + 1} of “${planning.names.get(of) ?? of}”: ${line.text}`]
        : [],
    ),
  );
  const rows = [...stepsOf(planning.plans).values()].flatMap((step) =>
    step.records.some((key) => keys.includes(key)) ? [`Step “${step.name}”`] : [],
  );
  return [...lines, ...rows];
}
