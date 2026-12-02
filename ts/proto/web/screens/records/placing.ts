import type { Chat, ChatEvent } from "../../api/chat.ts";
import { heldOf } from "../chat/entries.ts";
import { type Part, roadmapOf } from "../chat/parts.ts";

type Added = Extract<ChatEvent, { tool: "add" }>;
// What the project's chat knows about a specification entry.
export interface Placing {
  // The parts of the project it belongs to, by their IDs.
  readonly parts: readonly string[];
  // Whether the session settled it itself, without the person's words.
  readonly assumed: boolean;
  // How many records of the chat that stand wrote it or added to it.
  readonly decisions: number;
}
export interface Placings {
  // The parts of the roadmap, in its order, without the dropped ones.
  readonly parts: readonly Part[];
  readonly of: ReadonlyMap<string, Placing>;
}

// Where the chat puts each specification entry: read from the chat's records and its roadmap.
export function placingsOf(chat: Chat | null): Placings {
  if (!chat) return { parts: [], of: new Map() };
  const roadmap = roadmapOf(chat.events);
  const added = chat.events.filter(
    (event): event is Added => event.kind === "call" && event.tool === "add",
  );
  const replaced = new Set(added.map((each) => each.replaces));
  const of = new Map<string, Placing>();
  for (const add of added.filter((each) => !replaced.has(each.record)))
    for (const held of heldOf(add)) {
      const holder = roadmap.ofRecord.get(held.key);
      of.set(held.entry, {
        parts: [...(holder === undefined ? [] : [holder]), ...(roadmap.alsoOf.get(held.key) ?? [])],
        assumed: add.basis === "inferred",
        decisions: (of.get(held.entry)?.decisions ?? 0) + 1,
      });
    }
  return { parts: roadmap.parts.filter((part) => part.state !== "dropped"), of };
}
