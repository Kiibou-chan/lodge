import type { Chat, ChatEvent, Proposable } from "../../api/chat.ts";

interface Placed {
  readonly id: string;
  readonly at: string;
}
type Topic = Placed & { readonly kind: "topic"; readonly title: string };
type Said = Placed & {
  readonly kind: "message";
  readonly by: "session" | "person";
  readonly text: string;
};
// A quiet line on something that happened beside the conversation.
type Noticed = Placed & { readonly kind: "notice"; readonly text: string };
// A record the session added, where it came up.
export type Recorded = Placed & {
  readonly kind: "record";
  readonly record: string;
  // The title of the area its entry stands in.
  readonly area: string;
  readonly basis: "said" | "inferred";
  readonly seen: boolean;
  // Whether a later record of the chat replaced this one.
  readonly replaced: boolean;
};
// An operation with an effect, which the session proposes and the person answers.
export type Proposed = Placed & {
  readonly kind: "action";
  readonly operation: Proposable;
  readonly title: string;
  readonly text: string;
  readonly state: "asks" | "done" | "declined";
  readonly made: string | null;
};
type ChatItem = Topic | Said | Noticed | Recorded | Proposed;

// A chat as its page draws it.
export interface ChatView extends Omit<Chat, "events" | "seen"> {
  readonly items: readonly ChatItem[];
  // What the chat has not settled, as the session last listed it.
  readonly open: readonly string[];
}

type Call = Extract<ChatEvent, { kind: "call" }>;
// What a quiet line says about a call made beside the conversation, given the title of the
// record it concerns.
function noticeOf(call: Call, title: string): string | null {
  switch (call.tool) {
    case "stop":
      return "You stopped the reply.";
    case "confirm":
      return `You confirmed “${title}”.`;
    case "ask":
      return `You opened a thread on “${title}”.`;
    case "reply":
      return call.by === "person"
        ? `You replied in a thread on “${title}”.`
        : `The session replied in a thread on “${title}”.`;
    case "close":
      return `You resolved a thread on “${title}”.`;
    default:
      return null;
  }
}

// Draws a chat from its list of messages and calls, and from nothing else.
export function viewOf({ events, seen, ...chat }: Chat): ChatView {
  const shown = new Set(seen);
  const titles = new Map<string, string>();
  const replaced = new Set<string>();
  const answers = new Map<string, Extract<Call, { tool: "answer" }>>();
  for (const event of events) {
    if (event.kind !== "call") continue;
    if (event.tool === "add") {
      titles.set(event.record, event.title);
      if (event.replaces) replaced.add(event.replaces);
    }
    if (event.tool === "answer") answers.set(event.proposal, event);
  }
  let open: readonly string[] = [];
  const items: ChatItem[] = [];
  for (const event of events) {
    const { id, at } = event;
    if (event.kind === "message") {
      items.push({ kind: "message", id, at, by: event.by, text: event.text });
      continue;
    }
    switch (event.tool) {
      case "heading":
        items.push({ kind: "topic", id, at, title: event.title });
        break;
      case "open-points":
        open = event.points;
        break;
      case "add":
        items.push({
          kind: "record",
          id,
          at,
          record: event.record,
          area: event.area,
          basis: event.basis,
          seen: shown.has(id),
          replaced: replaced.has(event.record),
        });
        break;
      case "propose": {
        const answer = answers.get(id);
        items.push({
          kind: "action",
          id,
          at,
          operation: event.operation,
          title: event.title,
          text: event.text,
          state: answer ? (answer.accept ? "done" : "declined") : "asks",
          made: answer?.made ?? null,
        });
        break;
      }
      case "answer":
        break;
      default: {
        const record = "record" in event ? event.record : "ref" in event ? event.ref : "";
        const text = noticeOf(event, titles.get(record) ?? "");
        if (text) items.push({ kind: "notice", id, at, text });
      }
    }
  }
  return { ...chat, items, open };
}
