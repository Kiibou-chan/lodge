import { ranWords } from "../../../shared/sessions.ts";
import { TALK_NAMES } from "../../../shared/talkCalls.ts";
import type { ChatEvent } from "../../api/chat.ts";
import { count } from "../../parts/count.ts";

type Call = Extract<ChatEvent, { kind: "call" }>;

// The start of a longer text, cut at a word, for a line that points to the whole of it.
const CLIP = 160;
function clip(text: string): string {
  const plain = text
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= CLIP) return plain;
  return `${plain.slice(0, plain.lastIndexOf(" ", CLIP))} …`;
}

// What a quiet line says about a call made beside the conversation, given the title of the
// record, the text of the point, or the name of the part it concerns. A change to the roadmap's
// parts has none: the roadmap stands beside the chat.
export function noticeOf(call: Call, title: string): string | null {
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
    case "part-set":
      return {
        on: `You put the part “${title}” back on the list.`,
        later: `You moved the part “${title}” to later.`,
        dropped: `You dropped the part “${title}”.`,
      }[call.state];
    case "run-pause":
      return `You paused the planning of “${title}” after its current task.`;
    case "run-resume":
      return `You resumed the planning of “${title}”.`;
    case "waits":
      return call.part === undefined
        ? "You changed where the session waits for you, for every part."
        : `You changed where the session waits for you in “${title}”.`;
    case "overturn":
      return "You overturned a decision of the session. It plans again what depends on it.";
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
    case "ran":
      return `The session ran with ${ranWords(call)}.`;
    case "questions-ready":
      return "The session listed the detail questions of this plan. They wait for you above.";
    case "questions-confirm":
      return `You confirmed the detail questions: ${count(call.hers.length, "question")} for you, ${call.sessions.length} for the session.`;
    case "questions-drop":
      return "You dismissed the list of detail questions. The session talks them through.";
    case "talk-say":
      return `The session laid out the next thing of the talk: “${clip(call.text)}”`;
    case "talk-answer":
      return `The session in your seat answered: “${clip(call.text)}”`;
    case "talk-ask":
      return `The session has a question for you: “${call.text}”`;
    case "talk-areas":
      return `The session drew the map of the talk: ${count(call.areas.length, "area")}.`;
    case "talk-check":
      return `The check of the session's turn of the talk has ${count(call.findings.length, "finding")}.`;
    case "talk-missed":
      return `A review of the talk before it ended found ${count(call.findings.length, "thing")} it had not asked. The session takes them up.`;
    case "talk-done":
      return `The talk before the ${TALK_NAMES[call.task]} is done.`;
    case "talk-seat":
      return call.to === "author"
        ? "You chose to answer in the talks of this plan yourself."
        : "You chose a session to answer in your seat in the talks of this plan.";
    default:
      return null;
  }
}
