import type { Level, MustWait, NeedOf } from "../../shared/planCalls.ts";
import type { PlanStep } from "../../shared/planSteps.ts";
import type { PlanCall, StepNote } from "../../shared/plans.ts";
import type { TermCall } from "../../shared/terms.ts";
import { call } from "./client.ts";

interface Placed {
  readonly id: string;
  readonly at: string;
  readonly by: "person" | "session";
  // The plan whose own chat the event is in; absent in the project's chat.
  readonly thread?: string;
}
// The operation a proposal would run on the person's yes.
export type Proposable = "project-rename" | "task-new" | "roadmap" | "plan" | "contract" | "shape";
// The person's answer to one open point.
// Whether a part is on the list, parked for later, or not done at all.
export type PartStanding = "on" | "later" | "dropped";
// One thing a check found about a part of a proposed roadmap, as a sentence.
// One thing a check found, as a sentence; on a roadmap, about one part.
interface Found {
  readonly text: string;
  readonly part?: string;
}
// How a check ended. failed: it could not be run or its answer could not be read.
export interface Verdict {
  readonly outcome: "clean" | "found" | "failed";
  readonly findings: readonly Found[];
}
interface Finding {
  readonly part: string;
  readonly text: string;
}
// The working preference a call of the session followed, where it says it followed one, as it
// read when the call was made.
export interface Followed {
  readonly id: string;
  readonly text: string;
  readonly scope: "all" | "project";
}
interface Following {
  readonly follows?: Followed;
}
export interface Answer {
  readonly point: string;
  readonly text: string;
}
// A call to lodge that the person or the session made in a chat.
export type LookUp = "web-search" | "web-page" | "file-list" | "file" | "file-search";
type Call =
  | PlanCall
  | TermCall
  | { readonly tool: "heading"; readonly title: string }
  // The session's own list of what it still means to ask; the chat does not show it.
  // `raised` is what the turn's answers brought up, each with where it went; a list kept before
  // the session wrote that down has none.
  | {
      readonly tool: "to-ask";
      readonly matters: readonly string[];
      readonly raised?: readonly string[];
    }
  // The session looked something up outside the chat: what it searched the web or the project's
  // folder for, the address of the page it read, or the path of the file.
  | { readonly tool: "look-up"; readonly how: LookUp; readonly text: string }
  // One thing the chat has not settled; the event's ID names the point.
  | ({
      readonly tool: "open-point";
      readonly text: string;
      readonly choices?: readonly string[];
      readonly recommended?: string;
      // What taking each choice means for the project, one line for each, in their order.
      readonly means?: readonly string[];
      // Why the session would take it.
      readonly why?: string;
      // Whether more than one choice may be taken.
      readonly several?: boolean;
      // The part of the project the point belongs to.
      readonly part?: string;
      // Whether the point waits for its part's plan, and is not asked before.
      readonly later?: boolean;
      // The record that waits after a check, or the part of the proposed roadmap with a finding,
      // that the point asks her about.
      readonly about?: string;
    } & Following)
  // The person took up a point that waited for its part's plan.
  | { readonly tool: "point-now"; readonly point: string }
  | { readonly tool: "discuss"; readonly point: string }
  // The person wants to decide what the session concluded in a record; `with` took it back.
  | { readonly tool: "ask-instead"; readonly record: string; readonly with: string }
  // The session suggests a working preference, as one sentence. A later suggestion takes its
  // place.
  | { readonly tool: "preference-suggest"; readonly text: string }
  // The person's answer to the suggestion `of` names.
  | {
      readonly tool: "preference-answer";
      readonly of: string;
      readonly kept: "all" | "project" | null;
      readonly text?: string;
    }
  // The session suggests a name for the project, with one sentence on why. A later suggestion
  // takes its place, and so does a name the person gives the project herself.
  | { readonly tool: "name-suggest"; readonly name: string; readonly text?: string }
  // The person keeps the project's name: the suggestion `of` names waits no longer.
  | { readonly tool: "name-dismiss"; readonly of: string }
  // The session took back a plan it proposed, before the person answered.
  | { readonly tool: "retract"; readonly proposal: string }
  | { readonly tool: "settle-point"; readonly point: string; readonly reason: string }
  | { readonly tool: "respond"; readonly answers: readonly Answer[] }
  | ({
      readonly tool: "add";
      readonly record: string;
      // The specification entry the decision creates or edits.
      readonly entry: string;
      // The earlier record of this chat that this one replaces.
      readonly replaces?: string;
      // What this record takes over from an earlier one that stays in force: a record with one
      // entry, or one entry of a record with several. The entry reads as this record says it.
      readonly extends?: string;
      // The further entries this record folds into the one it extends, by what held them; they are
      // retired.
      readonly merges?: readonly string[];
      // The statement of a record with one entry.
      readonly text?: string;
      // The open points this record settles.
      readonly settles?: readonly string[];
      // The part of the project the record belongs to.
      readonly part?: string;
      readonly title: string;
      // The entries of a decision that creates or edits more than one, each with its text and
      // the part it belongs to.
      readonly entries?: readonly {
        readonly id: string;
        readonly title: string;
        readonly text: string;
        readonly part?: string;
      }[];
      readonly area: string;
      // said: the person's own words, restated; inferred: what the session concluded or chose.
      readonly basis: "said" | "inferred";
    } & Following)
  | {
      readonly tool: "propose";
      readonly operation: Proposable;
      readonly title: string;
      readonly text: string;
      // What a check of the roadmap still found when the proposal was made, each on one part.
      readonly findings?: readonly Finding[];
      readonly value: string;
      // What a check of a plan still found when the proposal was made, each on one step.
      readonly notes?: readonly StepNote[];
      // The records of the part that a proposed plan leaves unbuilt.
      readonly leaves?: readonly string[];
      // Why a contract, a plan, or a shape waits for her where she did not choose to look.
      readonly must?: MustWait;
    }
  | {
      readonly tool: "answer";
      readonly proposal: string;
      readonly accept: boolean;
      // The ID of what the operation made, for a plan its task.
      readonly made: string | null;
      // What the project was called before a rename.
      readonly before?: string; // The task made for each step of an accepted plan.
      readonly tasks?: Readonly<Record<string, string>>;
    }
  // One part of the project, as the roadmap lists it: named by the session in the chat, or by
  // the person on the roadmap. The event's ID names the part from then on.
  | {
      readonly tool: "part";
      readonly name: string;
      // One line on what the part is.
      readonly text: string;
      // Whether the part has a face, so that its plan starts at a mock.
      readonly mock?: boolean;
      // Earlier records and open points of the chat that belong to the part.
      readonly records?: readonly string[];
      readonly points?: readonly string[];
      // Records that stay in their own part and belong to this one as well.
      readonly shared?: readonly string[];
      // The roadmap it is a stage of, by the roadmap's ID; absent on the roadmap of the features.
      readonly roadmap?: string;
    }
  // The session took back parts it named, before the person's go, to name them again.
  | { readonly tool: "parts-withdraw"; readonly parts: readonly string[] }
  // A part's name, its line, or whether it has a face was changed, in place.
  | {
      readonly tool: "part-edit";
      readonly part: string;
      readonly name?: string;
      readonly text?: string;
      readonly mock?: boolean;
    }
  // Records and open points of the chat were put into a part, or out of every part.
  | { readonly tool: "place"; readonly items: readonly string[]; readonly part: string | null }
  // A record was put into a further part, and stays in the part that holds it.
  | { readonly tool: "share"; readonly record: string; readonly part: string }
  // A part was put before another one, or last.
  | { readonly tool: "part-move"; readonly part: string; readonly before: string | null }
  // The person parked a part, dropped it, or took it up again.
  | { readonly tool: "part-set"; readonly part: string; readonly state: PartStanding }
  // The person had a plan created for a part.
  | { readonly tool: "part-plan"; readonly part: string; readonly task: string }
  // Something to do that is no part and no plan; the event's ID names it.
  | { readonly tool: "todo"; readonly text: string; readonly part?: string }
  | { readonly tool: "todo-done"; readonly todo: string; readonly done: boolean }
  // The person took back her go for a roadmap: these parts are proposed again, and the
  // proposal waits again.
  | { readonly tool: "reopen"; readonly proposal: string; readonly parts: readonly string[] }
  // The person undid an earlier call; `with` names the calls that did it.
  | { readonly tool: "undo"; readonly of: string; readonly with: readonly string[] }
  // A check ran. `about` is the record, the open point, or the roadmap proposal it looked at;
  // empty for a reply, and for a roadmap that was not proposed yet.
  | ({
      readonly tool: "check";
      readonly of: "record" | "point" | "reply" | "roadmap" | "assumed";
      readonly about: string;
      readonly quote?: string;
    } & Verdict)
  | { readonly tool: "stop" }
  // The person gave the project another name, outside the chat.
  | { readonly tool: "rename"; readonly name: string; readonly before: string }
  | { readonly tool: "confirm"; readonly record: string }
  | { readonly tool: "ask"; readonly ref: string; readonly thread: string; readonly text: string }
  | { readonly tool: "reply"; readonly ref: string; readonly thread: string; readonly text: string }
  | { readonly tool: "close"; readonly ref: string; readonly thread: string };
export type ChatEvent = Placed &
  (
    | ({ readonly kind: "message"; readonly text: string } & Following)
    | ({ readonly kind: "call" } & Call)
  );

// One call of the session in the turn that runs; one still running has no `to`.
export interface TurnStep {
  readonly kind: string;
  readonly target?: string;
  readonly from: string;
  readonly to?: string;
  readonly refused?: true;
}
// A project's chat as a session would read it back: its messages and calls in order. The
// prototype's server makes the session's side up.
export interface Chat {
  readonly project: string;
  readonly agent: string;
  readonly state: "asks" | "working" | "idle";
  readonly status: string;
  // The turn that runs, where one does: when it started, and its calls so far.
  readonly turn?: { readonly since: string; readonly steps: readonly TurnStep[] } | undefined;
  readonly events: readonly ChatEvent[];
  // What the session of each plan's own chat is doing, where a turn runs in it.
  readonly threads: Readonly<
    Record<string, { readonly status: string; readonly turn?: Chat["turn"] }>
  >;
  // The events the person had on her screen.
  readonly seen: readonly string[];
  // The person's messages and sets of answers that the chat can go back to.
  readonly rewindable: readonly string[];
  // Set where the last write of the chat to its file failed.
  readonly unsaved?: true;
  // The name the chat was asked for, where the project has been renamed since.
  readonly movedFrom?: string;
}

export const readChat = (project: string) => call<Chat>("chat-read", { project });
// `thread` names the plan whose own chat is meant; null is the project's chat.
const place = (project: string, thread: string | null) =>
  thread === null ? { project } : { project, thread };
// `step` names the step of the plan whose chat she writes in, where it is a step's own.
export const sayInChat = (
  project: string,
  text: string,
  thread: string | null = null,
  step?: PlanStep,
) => call("chat-say", { ...place(project, thread), text, ...(step ? { step } : {}) });
export const respondInChat = (project: string, answers: readonly Answer[]) =>
  call("chat-respond", { project, answers });
// Takes the chat back to just before one of the person's messages or sets of answers, and
// answers with what she had written there.
export const rewindChat = (project: string, to: string) =>
  call<{ readonly text: string; readonly answers: readonly Answer[] }>("chat-rewind", {
    project,
    to,
  });
// Gives a project another name; answers with the name its addresses use afterwards.
export const renameProject = (project: string, name: string) =>
  call<{ project: string }>("chat-rename", { project, name });
export const stopTurn = (project: string, thread: string | null = null) =>
  call("chat-stop", place(project, thread));
export const answerProposal = (project: string, item: string, accept: boolean) =>
  call("chat-act", { project, item, accept });
// Confirms a go the session gave a stage of a plan, by the proposal it accepted. It records her
// confirmation only.
export const confirmGo = (project: string, proposal: string) =>
  call("chat-go-confirm", { project, proposal });
// Runs the check of a record or of a waiting roadmap proposal once more.
export const checkAgain = (project: string, of: "record" | "roadmap", about: string) =>
  call("chat-recheck", { project, of, about });
export const markSeen = (project: string, items: readonly string[]) =>
  call("chat-seen", { project, items });
// The records a task rests on, where the project chat made it or the roadmap did, with the part
// it is the plan of; null for any other task.
export const chatOrigin = (project: string, task: string) =>
  call<{
    readonly part: string | null;
    readonly records: readonly { readonly record: string; readonly title: string }[];
    // The open points the plan has to settle.
    readonly points: readonly string[];
  } | null>("chat-origin", { project, task });
// Keeps the project's name where the session suggested another one.
export const dismissName = (project: string, suggestion: string) =>
  call("chat-name-dismiss", { project, suggestion });
// Takes back a record the session concluded, and has the session ask it as an open point.
// Answers a suggested working preference: kept as `text` for all projects or for this one, or
// not kept.
export const answerPreference = (
  project: string,
  suggestion: string,
  keep: "all" | "project" | null,
  text: string,
) => call("chat-preference-answer", { project, suggestion, keep, text });
export const askInstead = (project: string, record: string) =>
  call("chat-ask-instead", { project, record });
// Takes up a point that waited for its part's plan, so that the chat asks it now.
export const takeUpPoint = (project: string, point: string) =>
  call("chat-point-now", { project, point });
// What the person does on the roadmap; each is kept as a call in the chat's list.
export const addPart = (project: string, name: string, text: string, mock: boolean) =>
  call("chat-part-add", { project, name, text, mock });
export const editPart = (
  project: string,
  part: string,
  name: string,
  text: string,
  mock: boolean,
) => call("chat-part-edit", { project, part, name, text, mock });
// Puts records and open points of the chat into a part, or out of every part.
export const placeItems = (project: string, items: readonly string[], part: string | null) =>
  call("chat-place", { project, items, part });
// Puts a part before another one, or last.
export const movePart = (project: string, part: string, before: string | null) =>
  call("chat-part-move", { project, part, before });
export const setPart = (project: string, part: string, state: PartStanding) =>
  call("chat-part-set", { project, part, state });
export const planPart = (project: string, part: string) =>
  call<{ readonly task: string }>("chat-part-plan", { project, part });
// Takes a built part up again: a new round of its planning and building starts from what is built.
export const takeUpAgain = (project: string, part: string, text: string) =>
  call("chat-part-again", { project, part, text });
// Where the session waits for her: in one part's planning, or with no part in every part's.
export const setWaits = (project: string, part: string | null, at: readonly Level[]) =>
  call("chat-waits", { project, part, at });
// Pauses a part's planning after the task that runs, or resumes it.
export const pauseRun = (project: string, part: string) =>
  call("chat-run-pause", { project, part });
export const resumeRun = (project: string, part: string) =>
  call("chat-run-resume", { project, part });
// Overturns a decision of the session: what depends on it is planned again, with `take` as the
// way she takes instead where she names one.
export const overturn = (project: string, decision: string, take?: string) =>
  call("chat-overturn", { project, decision, ...(take === undefined ? {} : { take }) });
// Changes the kind of what a part or a row needs of another, in the chat of the plan it is in.
export const setNeedKind = (
  project: string,
  thread: string,
  of: string,
  on: string,
  kind: NeedOf,
) => call("chat-need-kind", { project, thread, of, on, kind });
// Moves a detail question of a plan to the author or to the session, and confirms the list.
export const sortQuestion = (
  project: string,
  thread: string,
  question: string,
  to: "author" | "session",
) => call("chat-question-sort", { project, thread, question, to });
export const confirmQuestions = (
  project: string,
  thread: string,
  hers: readonly string[],
  sessions: readonly string[],
) => call("chat-questions-confirm", { project, thread, hers, sessions });
// Sets a plan's unconfirmed list of detail questions aside, so that its session talks them through.
export const dropQuestions = (project: string, thread: string) =>
  call("chat-questions-drop", { project, thread });
// Chooses who answers in the talks of a plan: a session in the author's seat, or herself.
export const setTalkSeat = (project: string, thread: string, to: "agent" | "author") =>
  call("chat-talk-seat", { project, thread, to });
// Answers a question of a plan's talk with one of its ways, by its index, or in her own words.
export const answerTalk = (
  project: string,
  thread: string,
  key: string,
  answer: { readonly way: number } | { readonly text: string },
) => call("chat-talk-answer", { project, thread, key, ...answer });
// Keeps the author's answer to a detail question as a rule for code of the project.
export const keepAnswerAsRule = (project: string, question: string) =>
  call("question-rule", { project, question });
export const addTodo = (project: string, text: string, part: string | null) =>
  call("chat-todo-add", { project, text, part });
export const setTodoDone = (project: string, todo: string, done: boolean) =>
  call("chat-todo-done", { project, todo, done });
// Replaces what a term means with the author's own wording.
export const changeTerm = (project: string, term: string, means: string) =>
  call("chat-term", { project, term, means });
// Removes a term, which is then no term of the project.
export const removeTerm = (project: string, term: string) =>
  call("chat-term-remove", { project, term });
// Approves a term as it stands, so that it is settled by the author.
export const confirmTerm = (project: string, term: string) =>
  call("chat-term-confirm", { project, term });
// A blank project under a dated default name; answers with that name.
export const newProject = async () =>
  (await call<{ readonly project: string }>("project-new")).project;
