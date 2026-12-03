// The detail questions of a plan as calls: the session names them and says when its list is
// complete, and decides its own with the ways it dropped; the author sorts them and confirms the
// list.
import type { Owner } from "../../shared/areas.ts";
import type { Way } from "../../shared/planCalls.ts";
import { type QuestionList, questionsOf } from "../../shared/questions.ts";
import type { ChatLog } from "../chats/log.ts";
import { planOf } from "../chats/planning.ts";
import type { Fresh } from "../chats/types.ts";

type Body = Readonly<Record<string, unknown>>;
const session = { kind: "call", by: "session" } as const;
const person = { kind: "call", by: "person" } as const;

const textIn = (body: Body, name: string, of: string) => {
  const value = body[name];
  if (typeof value !== "string" || value.trim() === "")
    throw new Error(`${of} needs "${name}" as text`);
  return value.trim();
};
// A list of ways, each with its text and why, or a refusal.
export function waysIn(body: Body, name: string, of: string): readonly Way[] {
  const value = body[name] ?? [];
  if (!Array.isArray(value) || value.some((each) => typeof each !== "object" || each === null))
    throw new Error(`${of} takes "${name}" as a list of ways, each with "text" and "why"`);
  return (value as Body[]).map((way) => ({
    text: textIn(way, "text", `a way of ${of}`),
    why: textIn(way, "why", `a way of ${of}`),
  }));
}
const listOf = (log: ChatLog, of: string): QuestionList => questionsOf(log.events, of);

// The calls of a session that list a plan's detail questions. Answers undefined for any other.
export function questionCall(log: ChatLog, body: Body): unknown {
  const tool = body["tool"];
  if (tool !== "question" && tool !== "questions-ready") return undefined;
  const plan = planOf(log, body["of"]);
  const list = listOf(log, plan.of);
  if (list.confirmed)
    throw new Error(
      "the author confirmed the list of detail questions: ask what is new as an open-point, or decide it with decide",
    );
  if (list.stage === "sorting")
    throw new Error(
      "your list is complete and waits for the author: end your turn, and she confirms it",
    );
  if (tool === "questions-ready")
    return { id: log.put({ ...session, tool: "questions-ready", of: plan.of }).id };
  const ways = waysIn(body, "ways", "question");
  if (ways.length < 2)
    throw new Error('a question has at least two "ways" to answer it, each with "text" and "why"');
  const pick = body["pick"];
  if (typeof pick !== "number" || !Number.isInteger(pick) || pick < 0 || pick >= ways.length)
    throw new Error(
      `"pick" is the index in "ways" of the way you would take, from 0 to ${ways.length - 1}`,
    );
  const made = log.put({
    ...session,
    tool: "question",
    of: plan.of,
    area: textIn(body, "area", "question"),
    text: textIn(body, "text", "question"),
    ways,
    pick,
  });
  return { question: made.id };
}

// The question a decision of the session answers, or a refusal: one of this plan that the
// confirmed list gives the session and that it has not decided.
export function decidedQuestion(log: ChatLog, of: string, id: unknown): string {
  const question = listOf(log, of).questions.find((each) => each.id === id);
  if (!question) throw new Error(`no detail question ${String(id)} in the plan of ${of}`);
  if (question.by !== "session")
    throw new Error(
      `the author decides ${question.id}: ask it with open-point, "about": "${question.id}"`,
    );
  if (question.decision !== null)
    throw new Error(`${question.id} is decided by ${question.decision} already`);
  return question.id;
}

// Whether a point is about a detail question of this chat.
export const isQuestion = (log: ChatLog, id: unknown) =>
  log.events.some((event) => event.id === id && event.kind === "call" && event.tool === "question");

// Why the contract of a plan cannot be proposed yet for its questions; null where it can.
export function questionsTooEarly(log: ChatLog, of: string): string | null {
  const list = listOf(log, of);
  const contract = planOf(log, of).contract.state;
  // A plan whose contract was proposed before plans had questions has no list.
  const before = !list.started && (contract === "accepted" || contract === "proposed");
  if (before || list.stage === "done") return null;
  return list.stage === "listing"
    ? "list the detail questions of this plan first: name each with question, and send questions-ready"
    : "the detail questions of this plan are not settled yet: the contract is proposed once each is answered or decided";
}

// The author's moves on the list of a plan's chat: one question to herself or to the session,
// and the confirmed list, which `hears` puts and answers with a turn. Answers undefined for any
// other operation.
export function questionAct(
  at: ChatLog,
  operation: string,
  body: Body,
  hears: (log: ChatLog, event: Fresh, text: string) => Promise<unknown>,
): Promise<unknown> | undefined {
  if (operation !== "chat-question-sort" && operation !== "chat-questions-confirm")
    return undefined;
  if (at.thread === null) throw new Error("Detail questions are asked in a plan's own chat.");
  const list = listOf(at, at.thread);
  if (list.stage !== "sorting")
    throw new Error(
      "The list of questions has changed since the page was loaded. Reload the page.",
    );
  const known = new Set(list.questions.map((each) => each.id));
  if (operation === "chat-question-sort") {
    const to = body["to"] as Owner;
    if (!known.has(String(body["question"])) || (to !== "author" && to !== "session"))
      throw new Error("This question was not moved. Reload the page and try again.");
    at.put({ ...person, tool: "question-sort", question: String(body["question"]), to });
    return Promise.resolve({});
  }
  const hers = (body["hers"] as string[] | undefined) ?? [];
  const sessions = (body["sessions"] as string[] | undefined) ?? [];
  const named = [...hers, ...sessions];
  if (named.length !== known.size || named.some((id) => !known.has(id)))
    throw new Error("The list was not confirmed because it has changed. Reload the page.");
  return hears(at, { ...person, tool: "questions-confirm", of: at.thread, hers, sessions }, "");
}
