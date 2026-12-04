// The detail questions of each plan as its chat's list gives them: the session lists them, the
// author sorts them between herself and the session and confirms the list, her questions are
// asked as open points, and the session decides its own. The server and the page both read them
// from here.
import type { Owner } from "./areas.ts";
import { isCall, type Listed, type Way } from "./planCalls.ts";
import { visible } from "./takeback.ts";

export interface Question {
  readonly id: string;
  readonly at: string;
  readonly of: string;
  readonly area: string;
  readonly text: string;
  readonly ways: readonly Way[];
  readonly pick: number;
  // Who decides it: as the author moved it, as the confirmed list says, or as its area says.
  readonly by: Owner;
  // Whether the author moved it from where its area put it.
  readonly moved: boolean;
  // The open point that asks it of the author, and whether a record or the session settled it.
  readonly point: string | null;
  readonly answered: boolean;
  // The session's decision on it that stands.
  readonly decision: string | null;
}
// listing: the session works the list out. sorting: the list waits for the author to confirm it.
// deciding: the session asks her questions and decides its own. asking: her questions are asked
// and wait for her answers. done: each is answered or decided.
type QuestionStage = "listing" | "sorting" | "deciding" | "asking" | "done";
export interface QuestionList {
  readonly of: string;
  readonly questions: readonly Question[];
  // Whether any call of the list was made; a plan from before questions has none.
  readonly started: boolean;
  // Whether the author set the unconfirmed list aside, to talk its questions through.
  readonly dropped: boolean;
  readonly confirmed: boolean;
  readonly stage: QuestionStage;
}

type Owners = (area: string) => Owner;

// The questions of one plan. `owner` says who decides an area's questions in the project; the
// page passes it, and a confirmed list does not need it.
export function questionsOf(
  events: readonly Listed[],
  of: string,
  owner: Owners = () => "author",
): QuestionList {
  const asked = new Map<
    string,
    Omit<Question, "by" | "moved" | "point" | "answered" | "decision">
  >();
  const sorted = new Map<string, Owner>();
  const points = new Map<string, string>();
  const settled = new Set<string>();
  const decisions = new Map<string, string>();
  const overturned = new Set<string>();
  let ready = false;
  let dropped = false;
  let confirmed: { hers: ReadonlySet<string> } | null = null;
  for (const event of visible(events)) {
    const call = event as Listed & Readonly<Record<string, unknown>>;
    if (isCall(event, "question") && event.of === of)
      asked.set(event.id, {
        id: event.id,
        at: event.at,
        of,
        area: event.area,
        text: event.text,
        ways: event.ways,
        pick: event.pick,
      });
    else if (isCall(event, "questions-ready") && event.of === of) ready = true;
    else if (isCall(event, "questions-drop") && event.of === of) dropped = true;
    else if (isCall(event, "question-sort")) sorted.set(event.question, event.to);
    else if (isCall(event, "questions-confirm") && event.of === of)
      confirmed = { hers: new Set(event.hers) };
    else if (isCall(event, "decide") && event.question !== undefined)
      decisions.set(event.question, event.id);
    else if (isCall(event, "overturn")) overturned.add(event.decision);
    else if (
      event.kind === "call" &&
      call["tool"] === "open-point" &&
      typeof call["about"] === "string"
    )
      points.set(call["about"], event.id);
    else if (event.kind === "call" && call["tool"] === "settle-point")
      settled.add(String(call["point"]));
    else if (event.kind === "call" && call["tool"] === "add" && Array.isArray(call["settles"]))
      for (const point of call["settles"] as string[]) settled.add(point);
  }
  const questions = [...asked.values()].map((each): Question => {
    const decision = decisions.get(each.id) ?? null;
    const lost = decision !== null && overturned.has(decision);
    const by: Owner = lost
      ? "author"
      : confirmed
        ? confirmed.hers.has(each.id)
          ? "author"
          : "session"
        : (sorted.get(each.id) ?? owner(each.area));
    const point = points.get(each.id) ?? null;
    return {
      ...each,
      by,
      moved: !confirmed && sorted.has(each.id) && sorted.get(each.id) !== owner(each.area),
      point,
      answered: point !== null && settled.has(point),
      decision: lost ? null : decision,
    };
  });
  const stage = (): QuestionStage => {
    if (dropped) return "done";
    if (!ready) return "listing";
    if (!confirmed) return "sorting";
    const hers = questions.filter((each) => each.by === "author");
    const left = (each: Question) =>
      each.by === "author" ? each.point === null : each.decision === null;
    if (questions.some(left)) return "deciding";
    return hers.every((each) => each.answered) ? "done" : "asking";
  };
  return {
    of,
    questions,
    started: !dropped && (asked.size > 0 || ready),
    dropped,
    confirmed: confirmed !== null,
    stage: stage(),
  };
}

// The questions grouped as the list shows them: the author's first, then the session's, each in
// the order of the areas and then as they were named.
export function sortedQuestions(
  questions: readonly Question[],
  areas: readonly string[],
): readonly Question[] {
  const place = (area: string) => {
    const at = areas.indexOf(area);
    return at === -1 ? areas.length : at;
  };
  return [...questions].sort(
    (a, b) =>
      Number(a.by === "session") - Number(b.by === "session") || place(a.area) - place(b.area),
  );
}
