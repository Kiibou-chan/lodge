// The calls that plan and build a part, as both sides keep them in a chat's list.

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
export type NeedOf = "contract" | "shape" | "built";
export const NEEDS_OF: readonly NeedOf[] = ["contract", "shape", "built"];
export interface Need {
  readonly on: string;
  readonly of: NeedOf;
}

// One line of a contract: one thing the part or subpart can do when it is built, with the entries
// of the chat it comes from. A line from no entry is the session's own.
export interface ContractLine {
  readonly text: string;
  readonly from: readonly string[];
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
  readonly things: readonly {
    readonly name: string;
    // What it is for, in one line.
    readonly text: string;
    // The step that writes it.
    readonly step?: string;
  }[];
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
  | { readonly tool: "shape"; readonly of: string; readonly files: readonly ShapeFile[] }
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
    }
  // The author overturned a decision of the session: what depends on it is planned again.
  | { readonly tool: "overturn"; readonly decision: string }
  // The author chose where the session waits for her: in one part's planning, or in every part's.
  | { readonly tool: "waits"; readonly part?: string; readonly levels: readonly Level[] }
  // The author paused the planning of a part after the task that runs, or resumed it.
  | { readonly tool: "run-pause"; readonly part: string }
  | { readonly tool: "run-resume"; readonly part: string }
  // A builder was started on a step.
  | { readonly tool: "build"; readonly step: string }
  // A builder ended: it built the step, it asks the author something, or it failed.
  | {
      readonly tool: "built";
      readonly step: string;
      readonly outcome: "built" | "asks" | "failed";
      readonly text: string;
      // The files it wrote or changed, from the project's folder.
      readonly files: readonly string[];
      // The build, by its "build" event, and how many of its findings and choices wait for the author.
      readonly run?: string;
      readonly waits?: number;
    }
  // The author sent a step back with what to change, or answered what its builder asked.
  | { readonly tool: "build-back"; readonly step: string; readonly text: string }
  // The author stopped the builder of a step.
  | { readonly tool: "build-stop"; readonly step: string }
  // The author looked at a step that waits for her look, and it is right.
  | { readonly tool: "step-ok"; readonly step: string };

// One thing a check found about a row of a proposed plan, as a sentence.
export interface StepNote {
  readonly step: string;
  readonly text: string;
}
// Why a proposal waits for the author although she did not choose to be asked at its level:
// the session could not fix what a check found, or it changes something she accepted.
export type MustWait = "problem" | "change";

// The other calls a plan is read from, with what of them matters here.
export type PlanRead =
  | PlanCall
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
      readonly operation: string;
      readonly value: string;
      readonly notes?: readonly StepNote[];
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
