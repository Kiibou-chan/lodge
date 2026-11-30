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
  // Whether the chat can go back to just before this message.
  readonly rewindable: boolean;
};
// The person's answers to open points, sent together.
type Answered = Placed & {
  readonly kind: "answers";
  readonly answers: readonly { readonly question: string; readonly text: string }[];
  readonly rewindable: boolean;
};
// One thing the chat has to settle, as the session noted it.
export interface Point {
  readonly id: string;
  readonly text: string;
  readonly choices: readonly string[];
  readonly recommended: string | null;
  readonly several: boolean;
  // open: waits for the person; answered: she answered and no record holds it yet.
  readonly state: "open" | "answered" | "settled";
  readonly answer: string | null;
  // The chat item that settled it: a record, or the line with the session's reason.
  readonly settledAt: string | null;
  readonly record: boolean;
}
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
type ChatItem = Topic | Said | Answered | Noticed | Recorded | Proposed;

// A chat as its page draws it.
export interface ChatView extends Omit<Chat, "events" | "seen" | "rewindable"> {
  readonly items: readonly ChatItem[];
  readonly points: readonly Point[];
}

type Call = Extract<ChatEvent, { kind: "call" }>;
// What a quiet line says about a call made beside the conversation, given the title of the
// record or the text of the point it concerns.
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
    case "settle-point":
      return `Settled without a record: “${title}”. ${call.reason}`;
    default:
      return null;
  }
}

// Draws a chat from its list of messages and calls, and from nothing else.
export function viewOf({ events, seen, rewindable, ...chat }: Chat): ChatView {
  const shown = new Set(seen);
  const back = new Set(rewindable);
  const points = new Map<string, Point>();
  const settle = (id: string, how: Partial<Point>) => {
    const point = points.get(id);
    if (point) points.set(id, { ...point, ...how });
  };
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
  const items: ChatItem[] = [];
  for (const event of events) {
    const { id, at } = event;
    if (event.kind === "message") {
      items.push({
        kind: "message",
        id,
        at,
        by: event.by,
        text: event.text,
        rewindable: back.has(id),
      });
      continue;
    }
    switch (event.tool) {
      case "heading":
        items.push({ kind: "topic", id, at, title: event.title });
        break;
      case "open-point":
        points.set(id, {
          id,
          text: event.text,
          choices: event.choices ?? [],
          recommended: event.recommended ?? null,
          several: event.several === true,
          state: "open",
          answer: null,
          settledAt: null,
          record: false,
        });
        break;
      case "respond":
        items.push({
          kind: "answers",
          id,
          at,
          answers: event.answers.map((answer) => ({
            question: points.get(answer.point)?.text ?? "",
            text: answer.text,
          })),
          rewindable: back.has(id),
        });
        for (const answer of event.answers)
          settle(answer.point, { state: "answered", answer: answer.text });
        break;
      case "add":
        for (const point of event.settles ?? [])
          settle(point, { state: "settled", settledAt: id, record: true });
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
        if (event.tool === "settle-point") settle(event.point, { state: "settled", settledAt: id });
        const record = "record" in event ? event.record : "ref" in event ? event.ref : "";
        const about =
          event.tool === "settle-point" ? points.get(event.point)?.text : titles.get(record);
        const text = noticeOf(event, about ?? "");
        if (text) items.push({ kind: "notice", id, at, text });
      }
    }
  }
  return { ...chat, items, points: [...points.values()] };
}
