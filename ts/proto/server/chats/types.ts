import type {
  BuildBeginCall,
  BuildPassCall,
  LineNote,
  MustWait,
  Need,
  ShapeNote,
} from "../../shared/planCalls.ts";
import type { PlanStep } from "../../shared/planSteps.ts";
import type { PlanCall, StepNote } from "../../shared/plans.ts";
import type { TermCall } from "../../shared/terms.ts";
import type { Followed } from "../preferences/types.ts";
import type { Progress } from "./progress.ts";

// A project's chat as a session would read it back: what was said, and each call to lodge that
// the person or the session made in it. The page draws from this list alone. The server keeps no
// conversation, so the prototype keeps these in memory; what a call made is real.
interface Placed {
  readonly id: string;
  readonly at: string;
  readonly by: "person" | "session";
  // The plan whose own chat the event is in; absent in the project's chat.
  readonly thread?: string;
}
// The operation a proposal would run on her yes.
export type Proposable = "project-rename" | "task-new" | "roadmap" | "plan" | "contract" | "shape";
// Whether a part is on the list, parked for later, or not done at all.
export type PartStanding = "on" | "later" | "dropped";
// One thing a check found about a part of a proposed roadmap, as a sentence.
export interface Finding {
  readonly part: string;
  readonly text: string;
}
// What a check looked at: a record against the person's words, an open point, the session's
// reply against the person's questions, or a proposed roadmap.
type Checked = "record" | "point" | "reply" | "roadmap" | "assumed";
// One thing a check found, as a sentence; on a roadmap, about one part.
export interface Found {
  readonly text: string;
  // On a record: about its reasoning alone, which is the session's text and not her words.
  readonly reasoning?: true;
  readonly part?: string;
}
// How a check ended. failed: it could not be run or its answer could not be read.
export interface Verdict {
  readonly outcome: "clean" | "found" | "failed";
  readonly findings: readonly Found[];
}
// The working preference a call of the session followed, where it says it followed one.
interface Following {
  readonly follows?: Followed;
}
export interface Answer {
  readonly point: string;
  readonly text: string;
}
export type LookUp = "web-search" | "web-page" | "file-list" | "file" | "file-search";
type Call =
  | PlanCall
  | BuildPassCall
  | BuildBeginCall
  | TermCall
  // The session heads the stretch of the chat that follows.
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
  // The session notes one thing the chat has not settled, with the answers it sees where it
  // sees some. The event's ID names the point from then on.
  | ({
      readonly tool: "open-point";
      readonly text: string;
      readonly choices?: readonly string[];
      // The choice the session would take.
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
  // The session talks an open point through with the person: what she answered to it so far is
  // no decision.
  | { readonly tool: "discuss"; readonly point: string }
  // The person wants to decide what the session concluded in a record: the record is taken back
  // by the record `with` names, and the session asks it as an open point.
  // `again` where she had taken a record back in this chat before.
  | {
      readonly tool: "ask-instead";
      readonly record: string;
      readonly with: string;
      readonly again?: boolean;
    }
  // The session suggests a working preference, as one sentence. A later suggestion takes its
  // place.
  | { readonly tool: "preference-suggest"; readonly text: string }
  // The person's answer to the suggestion `of` names: kept for all projects, for this one, or
  // not at all, with the sentence as she kept it.
  | {
      readonly tool: "preference-answer";
      readonly of: string;
      readonly kept: "all" | "project" | null;
      readonly text?: string;
    }
  // The session settles a point that no record settles, with its reason.
  | { readonly tool: "settle-point"; readonly point: string; readonly reason: string }
  // The person's answers to open points, sent together.
  | { readonly tool: "respond"; readonly answers: readonly Answer[] }
  // The session added a decision with the entry it creates. said: restated from her words and
  // confirmed with them; inferred: concluded or chosen by the session.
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
      readonly basis: "said" | "inferred";
    } & Following)
  // The session asks for her yes to an operation with an effect.
  | {
      readonly tool: "propose";
      readonly revision?: string;
      readonly operation: Proposable;
      readonly title: string;
      readonly text: string;
      // What a check of the roadmap still found when the proposal was made, each on one part.
      readonly findings?: readonly Finding[];
      // The new name, or the plan's title.
      readonly value: string;
      // What a check of a plan still found when the proposal was made, each on one step.
      readonly notes?: readonly StepNote[];
      // What it still found about the lines of the plan's contract, each by its place.
      readonly lineNotes?: readonly LineNote[];
      // What it still found about the names and files of a proposed shape of the code.
      readonly shapeNotes?: readonly ShapeNote[];
      // The records of the part that a proposed plan leaves unbuilt.
      readonly leaves?: readonly string[];
      // Why a contract, a plan, or a shape waits for her where she did not choose to look.
      readonly must?: MustWait;
    }
  // The session suggests a name for the project, with one sentence on why. A later suggestion
  // takes its place, and so does a name the person gives the project herself.
  | { readonly tool: "name-suggest"; readonly name: string; readonly text?: string }
  // The person keeps the project's name: the suggestion `of` names waits no longer.
  | { readonly tool: "name-dismiss"; readonly of: string }
  // The session took back a plan it proposed, before the person answered.
  | { readonly tool: "retract"; readonly proposal: string }
  // Her answer to a proposal, and the ID of what the operation made.
  | {
      readonly tool: "answer";
      readonly proposal: string;
      readonly accept: boolean;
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
      // The parts it needs something of, each with what it needs.
      readonly needs?: readonly Need[];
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
      readonly needs?: readonly Need[];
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
  // empty for a reply, and for a roadmap that was not proposed yet. A check of a record or a
  // point is kept only where it did not come out clean.
  | ({
      readonly tool: "check";
      readonly of: Checked;
      readonly about: string;
      // The person's words a record was checked against.
      readonly quote?: string;
    } & Verdict)
  | { readonly tool: "stop" }
  // The person gave the project another name, outside the chat.
  | { readonly tool: "rename"; readonly name: string; readonly before: string }
  // What was done to a record of this chat or in a thread on one, beside the chat.
  | { readonly tool: "confirm"; readonly record: string }
  // The person confirms the go the session gave a stage of a plan, named by its proposal.
  | { readonly tool: "go-confirm"; readonly proposal: string }
  | { readonly tool: "ask"; readonly ref: string; readonly thread: string; readonly text: string }
  | { readonly tool: "reply"; readonly ref: string; readonly thread: string; readonly text: string }
  | { readonly tool: "close"; readonly ref: string; readonly thread: string };

export type ChatEvent = Placed &
  (
    | ({
        readonly kind: "message";
        readonly text: string;
        // The step of the plan whose chat the person wrote it in, where that is a step's own.
        readonly step?: PlanStep;
      } & Following)
    | ({ readonly kind: "call" } & Call)
  );
// An event before the log gives it an ID and a time.
export type Fresh = ChatEvent extends infer Each
  ? Each extends ChatEvent
    ? Omit<Each, "id" | "at">
    : never
  : never;

export interface Chat {
  readonly project: string;
  readonly agent: string;
  // asks: a proposal waits for her; working: a turn runs; idle: waits for her next message.
  readonly state: "asks" | "working" | "idle";
  readonly status: string;
  // The turn that runs, where one does.
  readonly turn?: Progress | undefined;
  readonly events: readonly ChatEvent[];
  // What the session of each plan's own chat is doing, where a turn runs in it.
  readonly threads: Readonly<Record<string, { status: string; turn?: Progress | undefined }>>;
  // The events she had on her screen.
  readonly seen: readonly string[];
  // The person's messages and sets of answers that the chat can go back to.
  readonly rewindable: readonly string[];
  // Set where the last write of the chat to its file failed.
  readonly unsaved?: true;
  // The name the chat was asked for, where the project has been renamed since.
  readonly movedFrom?: string;
}
