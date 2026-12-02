import type { ChatEvent } from "../../api/chat.ts";

type Call = Extract<ChatEvent, { kind: "call" }>;

// The calls of a session that took records and open points out of their part only on their way
// into another: each of them is in a part again before anyone else acts. Such a call gets no line.
export function passingPlaces(events: readonly ChatEvent[]): ReadonlySet<string> {
  const passing = new Set<string>();
  // The items each such call still has outside every part.
  const out = new Map<string, Set<string>>();
  for (const event of events) {
    if (event.by !== "session") {
      out.clear();
      continue;
    }
    if (event.kind !== "call") continue;
    const taken =
      event.tool === "part"
        ? [...(event.records ?? []), ...(event.points ?? [])]
        : event.tool === "place" && event.part !== null
          ? event.items
          : [];
    for (const [call, items] of out) {
      for (const item of taken) items.delete(item);
      if (items.size === 0) {
        passing.add(call);
        out.delete(call);
      }
    }
    if (event.tool === "place" && event.part === null) out.set(event.id, new Set(event.items));
  }
  return passing;
}
// What a quiet line says about a call made beside the conversation, given the title of the
// record, the text of the point, or the name of the part it concerns, and for records and points
// that were moved the name of the part they went to.
export function noticeOf(call: Call, title: string, to = ""): string | null {
  const who = call.by === "person" ? "You" : "The session";
  switch (call.tool) {
    case "stop":
      return "You stopped the reply.";
    case "rename":
      return `You renamed the project from “${call.before}” to “${call.name}”.`;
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
    case "ask-instead":
      return `Taken back: “${title}”. The session asks you instead.`;
    case "preference-answer":
      if (call.kept === null) return null;
      return `You kept a working preference for ${call.kept === "all" ? "all projects" : "this project"}: “${call.text ?? ""}”`;
    case "discuss":
      return `In discussion: “${title}”`;
    case "settle-point":
      return `Settled without a record: “${title}”. ${call.reason}`;
    case "part":
      return `You added the part “${call.name}” to the roadmap.`;
    case "part-move":
      return `${who} moved the part “${title}” on the roadmap.`;
    case "part-edit":
      return `${who} edited the part “${title}”.`;
    case "place":
      return call.part === null
        ? `${who} removed ${title} from its part.`
        : `${who} moved ${title} to the part “${to}”.`;
    case "share":
      return `${who} put ${title} into the part “${to}” as well.`;
    case "part-set":
      return {
        on: `You put the part “${title}” back on the list.`,
        later: `You moved the part “${title}” to later.`,
        dropped: `You dropped the part “${title}”.`,
      }[call.state];
    case "part-plan":
      return `You created a plan for the part “${title}”.`;
    case "todo":
      return call.by === "person"
        ? `You added the to-do “${call.text}”.`
        : `The session added the to-do “${call.text}”.`;
    case "reopen":
      return "You undid accepting the roadmap.";
    case "todo-done":
      return call.done
        ? `You marked the to-do “${title}” as done.`
        : `You reopened the to-do “${title}”.`;
    default:
      return null;
  }
}
