// The calls that plan and build a part, as both sides keep them in a chat's list.
import type { Owner } from "./areas.ts";
import type { PassCall } from "./passCalls.ts";
import type { RoadmapCall } from "./roadmapCalls.ts";
import type { Ran } from "./sessions.ts";
import type { Outside, ShapeEntry, ShapeThing } from "./shapeTypes.ts";
import type { TalkCall } from "./talkCalls.ts";

// A place where the session waits for the author where she chose so: at a contract, at a plan,
// at the shape of the code, or at every built step.
export type Level = "contract" | "plan" | "shape" | "step";
export const LEVELS: readonly Level[] = ["contract", "plan", "shape", "step"];
// Where the session waits in a project that says nothing else.
export const DEFAULT_WAITS: readonly Level[] = ["contract"];

// What a part or a row needs of another one before it can go on. contract: what the other promises,
// so its own contract and plan wait for the other's contract. shape: the other's shape of the code,
// so its own shape waits for it. built: the other one built, so its own building waits for it.
// Each includes the ones before it.
// built-first: it built before this one can be planned at all.
export type NeedOf = "contract" | "shape" | "built" | "built-first";
export const NEEDS_OF: readonly NeedOf[] = ["contract", "shape", "built", "built-first"];
export interface Need {
  readonly on: string;
  readonly of: NeedOf;
}

// One line of a contract: one thing the part or subpart can do when it is built, with the entries
// of the chat it comes from. A line from no entry is the session's own. In a later round of a
// part, `was` is the place, from 1, of the line of the built contract that this line changes.
export interface ContractLine {
  readonly text: string;
  readonly from: readonly string[];
  readonly was?: number;
}
// Something a reader could expect of the part that another part covers.
export interface Elsewhere {
  readonly text: string;
  readonly part: string;
}
// One file of the shape of the code, with the modules, classes, and functions in it.
export interface ShapeFile {
  readonly path: string;
  readonly state: "new" | "changed";
  readonly things: readonly ShapeThing[];
}

// A line of its plan's contract that a row works on: `line` is the line's place in the contract,
// from 1, and `part` names in a few words which part of the line, where the row does only a part.
export interface RowLine {
  readonly line: number;
  readonly part?: string;
}
// One way to answer a question or to make a decision, with why one would take it.
export interface Way {
  readonly text: string;
  readonly why: string;
}
// The model and the effort a planner suggests for building a row, with its reason.
export interface Suggests {
  readonly model?: string;
  readonly effort?: string;
  readonly why: string;
}

export type PlanCall =
  // The session names one row of a plan: a step that is built directly, or a subpart that gets a
  // plan of its own. The event's ID names the row from then on.
  | {
      readonly tool: "step";
      // The part the plan belongs to.
      readonly part: string;
      // The subpart whose plan the row is in; absent in the part's own plan.
      readonly under?: string;
      // Whether the row is a subpart.
      readonly sub?: true;
      readonly name: string;
      // What the row builds; for a subpart, what it can do when it is built, in one sentence.
      readonly text: string;
      // How one sees that a step is built; empty for a subpart.
      readonly shows: string;
      // The records of the part that the row builds, wholly or a portion of.
      readonly records?: readonly string[];
      // The rows and parts it needs something of, each with what it needs.
      readonly needs?: readonly Need[];
      // How a plan written before needs said the same: the rows that have to be built before it.
      readonly after?: readonly string[];
      // Whether the author looks at what was built before the steps after it start.
      readonly look?: boolean;
      // The lines of its plan's contract it works on.
      readonly lines?: readonly RowLine[];
      readonly suggests?: Suggests;
    }
  // A row that has no go yet was changed in place.
  | {
      readonly tool: "step-edit";
      readonly step: string;
      readonly name?: string;
      readonly text?: string;
      readonly shows?: string;
      readonly records?: readonly string[];
      readonly needs?: readonly Need[];
      readonly after?: readonly string[];
      readonly look?: boolean;
      readonly lines?: readonly RowLine[];
      readonly suggests?: Suggests;
    }
  | { readonly tool: "step-drop"; readonly step: string }
  // The session wrote the contract of a part or of a subpart, in place of the one before.
  | {
      readonly tool: "contract";
      readonly of: string;
      readonly lines: readonly ContractLine[];
      readonly elsewhere?: readonly Elsewhere[];
    }
  // The session wrote the shape of the code for the steps of one plan, in place of the one before.
  | {
      readonly tool: "shape";
      readonly of: string;
      readonly files: readonly ShapeFile[];
      readonly outside?: readonly Outside[];
      readonly entries?: readonly ShapeEntry[];
    }
  // The session notes one decision it made in a contract, a plan, or a shape of the code, which
  // the author could have made differently. The event's ID names the decision.
  | {
      readonly tool: "decide";
      readonly of: string;
      readonly level: Exclude<Level, "step">;
      readonly text: string;
      readonly why: string;
      // The rows that depend on it; absent where every row under `of` does.
      readonly touches?: readonly string[];
      // The ways the session considered and did not take.
      readonly dropped?: readonly Way[];
      // The detail question of the plan it answers.
      readonly question?: string;
    }
  // What the session of a plan read to work it out, in place of what it said before for that
  // plan: records, the contracts and shapes of the code of parts and subparts by their IDs, and
  // files of the project's folder by their paths.
  | {
      readonly tool: "plan-read";
      readonly of: string;
      readonly records: readonly string[];
      readonly contracts: readonly string[];
      readonly shapes: readonly string[];
      readonly files: readonly string[];
    }
  // The session names one detail question it sees for a plan, under an area, with the ways to
  // answer it and the one it would take (`pick`, counted from 0). The event's ID names it.
  | {
      readonly tool: "question";
      readonly of: string;
      readonly area: string;
      readonly text: string;
      readonly ways: readonly Way[];
      readonly pick: number;
    }
  // The session's list of detail questions for a plan is complete.
  | { readonly tool: "questions-ready"; readonly of: string }
  // The author moved one question to herself or to the session.
  | { readonly tool: "question-sort"; readonly question: string; readonly to: Owner }
  // The author confirmed the list as it stood: who decides each question.
  | {
      readonly tool: "questions-confirm";
      readonly of: string;
      readonly hers: readonly string[];
      readonly sessions: readonly string[];
    }
  // The author set a plan's unconfirmed list of detail questions aside, to talk them through.
  | { readonly tool: "questions-drop"; readonly of: string }
  | TalkCall
  | PassCall
  | RoadmapCall
  // A turn of a chat's session ended; it ran with this model and effort, from `started` on.
  | ({ readonly tool: "ran"; readonly started?: string } & Ran)
  // The author overturned a decision of the session: what depends on it is planned again.
  | { readonly tool: "overturn"; readonly decision: string }
  // The author chose where the session waits for her: in one part's planning, or in every part's.
  | { readonly tool: "waits"; readonly part?: string; readonly levels: readonly Level[] }
  // The author paused the planning of a part after the task that runs, or resumed it.
  | { readonly tool: "run-pause"; readonly part: string }
  | { readonly tool: "run-resume"; readonly part: string }
  // A builder was started on a step, with the model and effort it runs with.
  | { readonly tool: "build"; readonly step: string; readonly ran?: Ran }
  // A builder ended: it built the step, it asks the author something, or it failed.
  | {
      readonly tool: "built";
      readonly step: string;
      readonly outcome: "built" | "asks" | "failed";
      readonly text: string;
      // The files it wrote or changed, from the project's folder.
      readonly files: readonly string[];
      // The commit lodge made of what it built, on the branch of its part.
      readonly commit?: string;
      readonly branch?: string;
      // The build, by its "build" event, and how many of its findings and choices wait for the author.
      readonly run?: string;
      readonly waits?: number;
      // The builder never started: the caller was told of it, so nothing wakes for it.
      readonly unstarted?: true;
    }
  // The author sent a step back with what to change, or answered what its builder asked.
  | { readonly tool: "build-back"; readonly step: string; readonly text: string }
  // The author stopped the builder of a step; `all` where one press of "Stop building" stopped every
  // builder of a plan.
  | { readonly tool: "build-stop"; readonly step: string; readonly all?: true }
  // The author looked at a step that waits for her look, and it is right.
  | { readonly tool: "step-ok"; readonly step: string; readonly why?: string }
  // lodge merged a part's branch into the folder's branch, or stopped where git could not.
  | {
      readonly tool: "merge";
      readonly part: string;
      readonly branch: string;
      readonly outcome: Merged;
      readonly text: string;
      // The files git reports a conflict in.
      readonly files: readonly string[];
      readonly commit?: string;
    }
  // The author took something back with what was built on it: the events it hides, and the
  // branches it set back. A kept run can be brought back or discarded later.
  | {
      readonly tool: "take-back";
      readonly what: TakeBackTarget;
      // The plan it is in or of: a part, or a subpart.
      readonly plan: string;
      // What was taken back and what went with it, in the words the author confirmed.
      readonly text: string;
      readonly also: readonly string[];
      readonly events: readonly string[];
      readonly keep: boolean;
      readonly branches: readonly SetBack[];
    }
  | { readonly tool: "bring-back"; readonly run: string }
  | { readonly tool: "discard"; readonly run: string }
  // The merging agent ended on a part whose merge had a conflict: resolved, or why it could not.
  | {
      readonly tool: "merge-agent";
      readonly part: string;
      readonly outcome: "resolved" | "cannot";
      readonly text: string;
      readonly files: readonly string[];
    };

// merged: the folder's branch has the part. conflict: git reports a conflict, and the merge was
// aborted. refused: git did not start the merge, as where the folder has changes in the way.
export type Merged = "merged" | "conflict" | "refused";
// What the author takes back: the building of a step, her look at it, a row, a decision, a
// contract, a plan's rows, a shape of the code, a part's planning as a whole, or a planning chat
// from one of her entries on.
export type TakeBackTarget =
  | { readonly kind: "build" | "look" | "row"; readonly step: string }
  | { readonly kind: "decision"; readonly decision: string }
  | { readonly kind: "contract" | "plan" | "shape" | "planning"; readonly of: string }
  | { readonly kind: "rewind"; readonly thread: string; readonly from: string };
// A part's branch that a taking back set back from one commit to an earlier one; `ref` keeps the
// later commits reachable where the run is kept.
export interface SetBack {
  readonly part: string;
  readonly branch: string;
  readonly from: string;
  readonly to: string;
  readonly ref: string | null;
}

// One thing a check found about a row of a proposed plan, as a sentence.
export interface StepNote {
  readonly step: string;
  readonly text: string;
}
// One thing a check found about a line of the contract of a proposed plan, by the line's place.
export interface LineNote {
  readonly line: number;
  readonly text: string;
}
// One thing a check found about a name or a file of a proposed shape of the code, by its path.
export interface ShapeNote {
  readonly path: string;
  readonly name?: string;
  readonly text: string;
}
export type PlanNote = StepNote | LineNote | ShapeNote;
// Why a proposal waits for the author although she did not choose to be asked at its level:
// the session could not fix what a check found, or it changes something she accepted.
export type MustWait = "problem" | "change";

// The author started the build of a plan: its coordinator's first turn follows.
export interface BuildBeginCall {
  readonly tool: "build-begin";
  readonly of: string;
}
export interface BuildPassCall {
  readonly tool: "build-pass";
  readonly step: string;
  readonly text: string;
}
// The other calls a plan is read from, with what of them matters here.
export type PlanRead =
  | PlanCall
  // The coordinator of a build passed a builder's question to the author, with why it could not
  // answer it.
  | BuildPassCall
  | BuildBeginCall
  | {
      readonly tool: "part";
      readonly name: string;
      readonly text: string;
      // The parts it needs something of.
      readonly needs?: readonly Need[];
    }
  | {
      readonly tool: "part-edit";
      readonly part: string;
      readonly name?: string;
      readonly text?: string;
      readonly needs?: readonly Need[];
    }
  | { readonly tool: "part-plan"; readonly part: string; readonly task: string }
  | {
      readonly tool: "propose";
      readonly revision?: string;
      readonly operation: string;
      readonly value: string;
      readonly notes?: readonly StepNote[];
      readonly lineNotes?: readonly LineNote[];
      readonly leaves?: readonly string[];
      readonly must?: MustWait;
    }
  | { readonly tool: "retract"; readonly proposal: string }
  | {
      readonly tool: "answer";
      readonly proposal: string;
      readonly accept: boolean;
      readonly tasks?: Readonly<Record<string, string>>;
    };
// Any event of a chat's list, as far as reading plans needs it.
export interface Listed {
  readonly id: string;
  readonly at: string;
  readonly by: "person" | "session";
  readonly kind: string;
  readonly tool?: string;
  // The plan whose own chat the event is in; absent in the project's chat.
  readonly thread?: string;
}
export const isCall = <T extends PlanRead["tool"]>(
  event: Listed,
  tool: T,
): event is Listed & Extract<PlanRead, { tool: T }> => event.kind === "call" && event.tool === tool;
