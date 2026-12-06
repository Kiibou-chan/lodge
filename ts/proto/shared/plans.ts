// The plans of a project's parts as its chat's list of calls gives them. The server and the page
// both read them from here, so that they cannot differ.
import type { Owner } from "./areas.ts";
import {
  type ContractLine,
  DEFAULT_WAITS,
  type Elsewhere,
  isCall,
  type Level,
  type LineNote,
  type Listed,
  type MustWait,
  type Need,
  type NeedOf,
  type RowLine,
  type ShapeFile,
  type Suggests,
  type Way,
} from "./planCalls.ts";
import { type QuestionList, questionsOf } from "./questions.ts";
import { FEATURES } from "./roadmapCalls.ts";
import {
  type RoadmapInfo,
  type RoadmapState,
  type Roadmaps,
  reworkGoing,
  roadmapState,
  roadmapsOf,
} from "./roadmaps.ts";
import {
  type Again,
  type Changes,
  earlierRounds,
  lastBuilt,
  lineChanges,
  type Round,
} from "./rounds.ts";
import type { Outside, ShapeEntry } from "./shapeTypes.ts";
import { visible } from "./takeback.ts";

export type { PlanCall, StepNote } from "./planCalls.ts";

type Who = "person" | "session";
// draft: named, without a go. planning: a subpart whose own plan has no go yet. waits: something
// it needs built is not built, or its plan's shape of the code has no go. ready: nothing holds it.
// building: a builder is on it, or rows of a subpart are left to build. asks: its builder asked
// something or failed. look: built, and the author looks at it before the steps after it start.
type StepState = "draft" | "planning" | "waits" | "ready" | "building" | "asks" | "look" | "built";
// What happened to a step while it was built, in order. reopened: a decision it depends on was
// overturned, so it is built again.
export type Run =
  | { readonly kind: "started"; readonly at: string; readonly id: string }
  | { readonly kind: "stopped" | "reopened"; readonly at: string }
  | {
      readonly kind: "accepted";
      readonly at: string;
      readonly by: "person" | "session";
      readonly why?: string;
    }
  | {
      readonly kind: "back";
      readonly at: string;
      readonly text: string;
      readonly by: "person" | "session";
    }
  | {
      readonly kind: "built" | "asks" | "failed";
      readonly at: string;
      readonly text: string;
      readonly files: readonly string[];
      // How many findings and choices of the build wait for the author.
      readonly waits?: number;
    };
export interface Step {
  readonly id: string;
  readonly part: string;
  // The plan the row is in: its part, or the subpart above it.
  readonly under: string;
  // Whether the row is a subpart, which gets a plan of its own.
  readonly sub: boolean;
  readonly name: string;
  readonly text: string;
  readonly shows: string;
  readonly records: readonly string[];
  readonly needs: readonly Need[];
  readonly look: boolean;
  // The lines of its plan's contract it works on.
  readonly lines: readonly RowLine[];
  // The task the go made for it.
  readonly task: string | null;
  readonly state: StepState;
  readonly runs: readonly Run[];
  // What a check found about it when its plan was proposed.
  readonly notes: readonly string[];
  // The model and effort its planner suggests for building it.
  readonly suggests: Suggests | null;
  // The round of its part it was named in, from 1.
  readonly round: number;
}
// How far a contract, a plan's rows, or a shape of the code is. none: not written. written: not
// proposed, or changed since its go. proposed: it waits for the author. accepted: it has a go.
type Stage = "none" | "written" | "proposed" | "accepted";
interface Gate {
  readonly state: Stage;
  // Who gave the go that stands.
  readonly by: Who | null;
  // The proposal that waits for the author, with why it waits where she did not choose to look.
  readonly proposal: string | null;
  readonly must: MustWait | null;
  // Whether the next proposal waits for the author whatever she chose: she gave an earlier go, or
  // she overturned a decision in it.
  readonly hers: boolean;
}
export interface Contract extends Gate {
  // fresh: the line was not there at the go named in `since`. change: how it stands against the
  // contract as built, in a later round of a part; null in the first.
  readonly lines: readonly (ContractLine & {
    readonly fresh: boolean;
    readonly change: Changes["lines"][number] | null;
  })[];
  readonly elsewhere: readonly Elsewhere[];
  // The last go the lines are compared with: of the roadmap, of the plan above, of the contract,
  // or the contract as built when the part was taken up again.
  readonly since: "roadmap" | "plan" | "contract" | "round" | null;
  // In a later round of a part, the lines of the built contract that this one no longer has.
  readonly removed: readonly ContractLine[];
}
interface Drawn {
  readonly files: readonly ShapeFile[];
  readonly outside?: readonly Outside[] | undefined;
  readonly entries?: readonly ShapeEntry[] | undefined;
}
interface Shape extends Gate {
  readonly files: readonly ShapeFile[];
  readonly outside: readonly Outside[];
  readonly entries: readonly ShapeEntry[];
  // The files as they had the go that stands, where they changed since; null otherwise.
  readonly before: readonly ShapeFile[] | null;
}
// planning: started, and no row has a go. proposed: rows wait for the author's go. building: rows
// are left to build. built: every row is built.
type PlanState = "planning" | "proposed" | "building" | "built";
// One thing that is not there yet, which something waits for: what it is of, and what of it.
export interface Hold {
  readonly on: string;
  readonly name: string;
  readonly of: NeedOf;
}
// What holds a part or a row back at each stage: working out its contract and plan, working out
// its shape of the code, and building it.
export interface Holds {
  readonly plan: readonly Hold[];
  readonly shape: readonly Hold[];
  readonly build: readonly Hold[];
}
export interface Plan {
  // What the plan is of: a part, or a subpart of a plan above.
  readonly of: string;
  readonly part: string;
  readonly name: string;
  readonly text: string;
  // The plan above, and how many are above.
  readonly parent: string | null;
  readonly depth: number;
  // The plan as a task of the project.
  readonly task: string | null;
  readonly state: PlanState;
  readonly steps: readonly Step[];
  // Who gave the go for its rows, the proposal that waits, and why it waits.
  readonly by: Who | null;
  readonly proposal: string | null;
  readonly must: MustWait | null;
  readonly hers: boolean;
  // The records the proposed plan leaves unbuilt.
  readonly leaves: readonly string[];
  // What a check found about the lines of its contract when the plan was proposed.
  readonly lineNotes: readonly LineNote[];
  readonly contract: Contract;
  readonly shape: Shape;
  readonly needs: readonly Need[];
  readonly holds: Holds;
  // The round the plan is in, from 1: a built part taken up again starts the next. `again` says
  // when and what for, in a later round, and `earlier` holds the rounds before it as built.
  readonly round: number;
  readonly again: { readonly at: string; readonly text: string } | null;
  readonly earlier: readonly Round[];
}
// One decision of the session, with what depends on it and who gave the go it is in.
export interface Decision {
  readonly id: string;
  readonly at: string;
  readonly part: string;
  readonly of: string;
  readonly level: Exclude<Level, "step">;
  readonly text: string;
  readonly why: string;
  // The rows that depend on it.
  readonly depends: readonly string[];
  readonly overturned: boolean;
  // The ways the session considered and did not take.
  readonly dropped: readonly Way[];
}
export interface Planning {
  // Every plan of the chat: each part's in the order they were started, with the plans of its
  // subparts after it.
  readonly plans: readonly Plan[];
  readonly decisions: readonly Decision[];
  // Where the session waits for the author in a part's planning.
  readonly waits: (part: string) => readonly Level[];
  // The parts whose planning the author paused.
  readonly paused: ReadonlySet<string>;
  // The names of the project's parts and of every row.
  readonly names: ReadonlyMap<string, string>;
  // The rows that must finish before this plan is built.
  readonly completionRows: (of: string) => readonly string[];
  // Whether a planning proposal still waits for a go on the revision it reviewed.
  readonly proposalRevision: (operation: string, of: string) => string;
  readonly currentProposal: (id: string) => boolean;
  // What a part or a row needs of others, and what of that is not there yet; its own and that of
  // everything above it.
  readonly needs: (of: string) => readonly Need[];
  readonly holds: (of: string) => Holds;
  // The contract of each part and of each subpart, planned or not.
  readonly contracts: ReadonlyMap<string, Contract>;
  // The detail questions of a plan; `owner` says who decides an area's questions before the list
  // is confirmed.
  readonly questions: (of: string, owner?: (area: string) => Owner) => QuestionList;
  // The project's roadmaps, the rework that holds the building of the features, the one that
  // holds the building of a part, and how far a roadmap is; a part is built when the round it is
  // in is. Only the parts of the features are held: a rework's stages are built while it goes on.
  readonly roadmaps: Roadmaps;
  readonly holding: RoadmapInfo | null;
  readonly heldBy: (part: string) => RoadmapInfo | null;
  readonly roadmapState: (roadmap: string) => RoadmapState;
}

// The needs a call gives: its own, or the rows an earlier plan said it comes after.
const needsIn = (call: { needs?: readonly Need[]; after?: readonly string[] }) =>
  call.needs ?? call.after?.map((on): Need => ({ on, of: "built" }));

type KeptStep = Omit<Step, "state"> & {
  readonly revision: string;
  readonly approvedContract: string | null;
  readonly by: Who | null;
};
interface KeptGate<T> {
  now: T;
  revision: string;
  approval: string | null;
  // What had the go that stands, as text to compare with.
  accepted: string | null;
  by: Who | null;
  hers: boolean;
  // What had the go before the part was taken up again, as text to compare with.
  prior: string | null;
}
interface KeptContract
  extends KeptGate<{ lines: readonly ContractLine[]; elsewhere: readonly Elsewhere[] }> {
  base: readonly string[] | null;
  since: Contract["since"];
  // The lines as built, from the round that took the part up again on.
  built: readonly ContractLine[] | null;
}
type Open = {
  operation: string;
  of: string;
  revision: string;
  leaves: readonly string[];
  lineNotes: readonly LineNote[];
  must: MustWait | null;
};
const GATED = ["contract", "plan", "shape"];

function stateOf(step: KeptStep, held: () => boolean, looks: boolean): StepState {
  const last = step.runs.at(-1);
  switch (last?.kind) {
    case "started":
      return "building";
    case "asks":
    case "failed":
      return "asks";
    case "built":
      return step.look || looks || (last.waits ?? 0) > 0 ? "look" : "built";
    case "accepted":
      return "built";
    default:
      return held() ? "waits" : "ready";
  }
}

// A fold of a chat's list into its planning, one event at a time: `add` takes the next event of
// the list, `plans` gives the plans as they stand then, and `planning` everything the list says
// about planning then. `events` is the list that roadmaps and questions are read from.
export interface PlanningFold {
  readonly add: (event: Listed) => void;
  readonly plans: () => Plan[];
  readonly planning: () => Planning;
}

// Everything the chat's list says about planning: plans, decisions, and what the author chose.
export function planningOf(events: readonly Listed[]): Planning {
  const fold = planningFold(events);
  for (const event of visible(events)) fold.add(event);
  return fold.planning();
}

// The fold behind `planningOf`, for a reader that needs the plans after each event.
export function planningFold(events: readonly Listed[]): PlanningFold {
  const parts = new Map<string, { name: string; text: string; needs: readonly Need[] }>();
  const roots = new Map<string, string>();
  const steps = new Map<string, KeptStep>();
  const contracts = new Map<string, KeptContract>();
  const shapes = new Map<string, KeptGate<Drawn>>();
  const decided = new Map<string, Omit<Decision, "depends" | "part">>();
  const touches = new Map<string, readonly string[] | undefined>();
  const open = new Map<string, Open>();
  const roadmaps = new Set<string>();
  const hers = new Set<string>();
  const waiting = new Map<string, readonly Level[]>();
  const paused = new Set<string>();
  // What each taking up again of a part kept of the round before it.
  const again = new Map<string, readonly Again[]>();
  const roundOf = (part: string) => (again.get(part)?.length ?? 0) + 1;
  const change = (id: string, how: (step: KeptStep) => KeptStep) => {
    const step = steps.get(id);
    if (step) steps.set(id, how(step));
  };
  const ran = (id: string, run: Run) =>
    change(id, (step) => ({ ...step, runs: [...step.runs, run] }));
  const under = (of: string) => [...steps.values()].filter((step) => step.under === of);
  const inRound = (of: string, row: { readonly round: number }) =>
    steps.has(of) || row.round === roundOf(of);
  const currentRows = (of: string) => under(of).filter((row) => inRound(of, row));
  const contractOf = (of: string): KeptContract => {
    const kept = contracts.get(of) ?? {
      now: { lines: [], elsewhere: [] },
      revision: "",
      approval: null,
      accepted: null,
      by: null,
      hers: false,
      prior: null,
      base: null,
      since: null,
      built: null,
    };
    contracts.set(of, kept);
    return kept;
  };
  const shapeOf = (of: string) => {
    const kept = shapes.get(of) ?? {
      now: { files: [] },
      revision: "",
      approval: null,
      accepted: null,
      by: null,
      hers: false,
      prior: null,
    };
    shapes.set(of, kept);
    return kept;
  };
  const write = <T>(kept: KeptGate<T>, now: T, revision: string) => {
    if (JSON.stringify(kept.now) !== JSON.stringify(now)) kept.revision = revision;
    kept.now = now;
  };
  const contractRevision = (of: string) => contractOf(of).revision;
  const contractApproved = (of: string) => {
    const kept = contractOf(of);
    return kept.approval === kept.revision;
  };
  const revisionOf = (operation: string, of: string): string => {
    if (operation === "contract") return contractRevision(of);
    const contract = contractRevision(of);
    if (operation === "shape") return JSON.stringify([contract, shapeOf(of).revision]);
    return JSON.stringify([
      contract,
      currentRows(of).map((row) => [
        row.id,
        row.revision,
        row.sub ? contractRevision(row.id) : null,
      ]),
    ]);
  };
  const currentProposal = (id: string): boolean => {
    const asked = open.get(id);
    return (
      asked !== undefined &&
      asked.revision === revisionOf(asked.operation, asked.of) &&
      (asked.operation === "contract" || contractApproved(asked.of))
    );
  };
  const rowApproved = (row: KeptStep) =>
    row.approvedContract !== null &&
    (row.approvedContract === contractRevision(row.under) ||
      (!row.sub &&
        ["started", "built", "accepted", "asks", "failed"].includes(row.runs.at(-1)?.kind ?? "")));
  const based = (of: string, since: Contract["since"]) => {
    const kept = contractOf(of);
    kept.base = kept.now.lines.map((line) => line.text);
    kept.since = since;
  };
  // Takes the go from a row and from every row under it; one that was built is built again.
  const reopen = (id: string, at: string, keep: boolean) => {
    const step = steps.get(id);
    if (!step) return;
    if (step.runs.length > 0 && step.runs.at(-1)?.kind !== "reopened")
      ran(id, { kind: "reopened", at });
    if (!keep) change(id, (each) => ({ ...each, approvedContract: null, by: null }));
    if (step.sub) for (const inner of under(id)) reopen(inner.id, at, keep);
  };
  const add = (event: Listed) => {
    const { id, at } = event;
    if (isCall(event, "part"))
      parts.set(id, { name: event.name, text: event.text, needs: event.needs ?? [] });
    else if (isCall(event, "part-edit")) {
      const before = parts.get(event.part);
      if (before)
        parts.set(event.part, {
          name: event.name ?? before.name,
          text: event.text ?? before.text,
          needs: event.needs ?? before.needs,
        });
    } else if (isCall(event, "part-plan")) roots.set(event.part, event.task);
    else if (isCall(event, "step"))
      steps.set(id, {
        id,
        part: event.part,
        under: event.under ?? event.part,
        sub: event.sub === true,
        name: event.name,
        text: event.text,
        shows: event.shows,
        records: event.records ?? [],
        needs: needsIn(event) ?? [],
        look: event.look === true,
        lines: event.lines ?? [],
        task: null,
        revision: id,
        approvedContract: null,
        by: null,
        runs: [],
        notes: [],
        suggests: event.suggests ?? null,
        round: roundOf(event.part),
      });
    else if (isCall(event, "step-edit")) {
      const { name, text, shows, records, look, lines, suggests } = event;
      const needs = needsIn(event);
      change(event.step, (before) => ({
        ...before,
        ...(name !== undefined ? { name } : {}),
        ...(text !== undefined ? { text } : {}),
        ...(shows !== undefined ? { shows } : {}),
        ...(records !== undefined ? { records } : {}),
        ...(needs !== undefined ? { needs } : {}),
        ...(look !== undefined ? { look } : {}),
        ...(lines !== undefined ? { lines } : {}),
        ...(suggests !== undefined ? { suggests } : {}),
        revision: id,
        notes: [],
      }));
    } else if (isCall(event, "step-drop")) {
      steps.delete(event.step);
      for (const each of steps.values())
        if (each.needs.some((need) => need.on === event.step))
          change(each.id, (step) => ({
            ...step,
            revision: id,
            needs: step.needs.filter((need) => need.on !== event.step),
          }));
    } else if (isCall(event, "contract"))
      write(contractOf(event.of), { lines: event.lines, elsewhere: event.elsewhere ?? [] }, id);
    else if (isCall(event, "shape"))
      write(
        shapeOf(event.of),
        {
          files: event.files,
          outside: event.outside,
          entries: event.entries,
        },
        id,
      );
    else if (isCall(event, "decide")) {
      decided.set(id, {
        id,
        at,
        of: event.of,
        level: event.level,
        text: event.text,
        why: event.why,
        overturned: false,
        dropped: event.dropped ?? [],
      });
      touches.set(id, event.touches);
    } else if (isCall(event, "overturn")) {
      const decision = decided.get(event.decision);
      if (!decision || decision.overturned) return;
      decided.set(decision.id, { ...decision, overturned: true });
      hers.add(`${decision.level}:${decision.of}`);
      const rows = touches.get(decision.id) ?? under(decision.of).map((step) => step.id);
      if (decision.level === "contract") {
        const kept = contractOf(decision.of);
        kept.accepted = null;
        kept.approval = null;
        for (const [proposal, asked] of open) if (asked.of === decision.of) open.delete(proposal);
      }
      // The shape of the code rests on the plan, and the plan on the contract.
      const shaped = shapeOf(decision.of);
      shaped.accepted = null;
      shaped.revision = id;
      for (const row of rows) reopen(row, at, decision.level === "shape");
    } else if (isCall(event, "waits")) waiting.set(event.part ?? "", event.levels);
    else if (isCall(event, "part-again")) {
      const kept = contractOf(event.part);
      const runs = [...steps.values()].flatMap((step) =>
        step.part === event.part ? step.runs : [],
      );
      const rounds = again.get(event.part) ?? [];
      again.set(event.part, [
        ...rounds,
        { at, text: event.text, lines: kept.now.lines, built: lastBuilt(runs) },
      ]);
      // The round's contract and shape of the code start as built, and need a go of their own,
      // given where the author's waits say, as for a first round.
      kept.prior = kept.accepted ?? kept.prior;
      kept.accepted = null;
      kept.revision = id;
      kept.hers = false;
      kept.built = kept.now.lines;
      based(event.part, "round");
      const shaped = shapeOf(event.part);
      shaped.prior = shaped.accepted ?? shaped.prior;
      shaped.accepted = null;
      shaped.hers = false;
    } else if (isCall(event, "run-pause")) paused.add(event.part);
    else if (isCall(event, "run-resume")) paused.delete(event.part);
    else if (isCall(event, "propose")) {
      if (event.operation === "roadmap") roadmaps.add(id);
      if (!GATED.includes(event.operation)) return;
      if (event.operation !== "contract" && !contractApproved(event.value)) return;
      for (const [earlier, asked] of open)
        if (asked.of === event.value && asked.operation === event.operation) open.delete(earlier);
      open.set(id, {
        operation: event.operation,
        of: event.value,
        revision: event.revision ?? revisionOf(event.operation, event.value),
        leaves: event.leaves ?? [],
        lineNotes: event.lineNotes ?? [],
        must: event.must ?? null,
      });
      if (event.operation === "plan")
        for (const step of currentRows(event.value))
          if (!rowApproved(step))
            change(step.id, (each) => ({
              ...each,
              notes: (event.notes ?? []).flatMap((note) =>
                note.step === each.id ? [note.text] : [],
              ),
            }));
    } else if (isCall(event, "retract")) open.delete(event.proposal);
    else if (isCall(event, "answer")) {
      if (roadmaps.delete(event.proposal) && event.accept)
        for (const part of parts.keys()) based(part, "roadmap");
      const asked = open.get(event.proposal);
      if (!asked) return;
      const current = currentProposal(event.proposal);
      open.delete(event.proposal);
      if (!event.accept || !current) return;
      const mine = event.by === "person";
      if (mine) hers.delete(`${asked.operation}:${asked.of}`);
      if (asked.operation === "contract") {
        const kept = contractOf(asked.of);
        kept.approval = asked.revision;
        kept.accepted = JSON.stringify(kept.now);
        kept.by = event.by;
        kept.hers ||= mine;
        based(asked.of, "contract");
      } else if (asked.operation === "shape") {
        const kept = shapeOf(asked.of);
        kept.approval = asked.revision;
        kept.accepted = JSON.stringify(kept.now);
        kept.by = event.by;
        kept.hers ||= mine;
      } else
        for (const step of currentRows(asked.of)) {
          if (rowApproved(step)) continue;
          change(step.id, (each) => ({
            ...each,
            approvedContract: contractRevision(asked.of),
            by: event.by,
            task: event.tasks?.[each.id] ?? each.task,
            notes: [],
          }));
          if (step.sub && contractOf(step.id).base === null) based(step.id, "plan");
        }
    } else if (isCall(event, "build")) ran(event.step, { kind: "started", at, id });
    else if (isCall(event, "built"))
      ran(event.step, {
        kind: event.outcome,
        at,
        text: event.text,
        files: event.files,
        ...(event.waits ? { waits: event.waits } : {}),
      });
    else if (isCall(event, "build-back"))
      ran(event.step, { kind: "back", at, text: event.text, by: event.by });
    else if (isCall(event, "build-stop")) ran(event.step, { kind: "stopped", at });
    else if (isCall(event, "step-ok"))
      ran(event.step, {
        kind: "accepted",
        at,
        by: event.by,
        ...(event.why ? { why: event.why } : {}),
      });
  };

  const waits = (part: string) => waiting.get(part) ?? waiting.get("") ?? DEFAULT_WAITS;
  const waitingFor = (operation: string, of: string) =>
    [...open].find(
      ([id, asked]) => asked.operation === operation && asked.of === of && currentProposal(id),
    );
  const gate = <T>(kept: KeptGate<T>, level: string, of: string, empty: boolean): Gate => {
    const asked = waitingFor(level, of);
    return {
      state: asked
        ? "proposed"
        : kept.approval === revisionOf(level, of) && (level === "contract" || contractApproved(of))
          ? "accepted"
          : empty
            ? "none"
            : "written",
      by: kept.accepted === null ? null : kept.by,
      proposal: asked?.[0] ?? null,
      must: asked?.[1].must ?? null,
      hers: kept.hers || hers.has(`${level}:${of}`),
    };
  };
  const contract = (of: string): Contract => {
    const kept = contractOf(of);
    const changes = kept.built === null ? null : lineChanges(kept.built, kept.now.lines);
    return {
      ...gate(kept, "contract", of, kept.now.lines.length === 0),
      lines: kept.now.lines.map((line, at) => ({
        ...line,
        fresh: kept.base !== null && !kept.base.includes(line.text),
        change: changes?.lines[at] ?? null,
      })),
      elsewhere: kept.now.elsewhere,
      since: kept.since,
      removed: changes?.removed ?? [],
    };
  };
  const shape = (of: string): Shape => {
    const kept = shapeOf(of);
    return {
      ...gate(kept, "shape", of, kept.now.files.length === 0),
      files: kept.now.files,
      outside: kept.now.outside ?? [],
      entries: kept.now.entries ?? [],
      before: changedFrom(kept.accepted ?? kept.prior, kept.now),
    };
  };
  // The files as they had a go, where they changed since; null otherwise.
  const changedFrom = (had: string | null, now: Drawn) =>
    had !== null && had !== JSON.stringify(now) ? (JSON.parse(had) as Drawn).files : null;
  // What a part or a row needs: its own, and what everything above it needs.
  const needsOf = (of: string): readonly Need[] => {
    const row = steps.get(of);
    return row ? [...row.needs, ...needsOf(row.under)] : (parts.get(of)?.needs ?? []);
  };
  const nameOf = (of: string) => steps.get(of)?.name ?? parts.get(of)?.name ?? of;
  // Whether a part's or a subpart's contract has its go; a step has none to wait for.
  const promised = (of: string): boolean => {
    const row = steps.get(of);
    if (row ? !row.sub : !parts.has(of)) return true;
    // A part taken up again keeps the contract it was built with until the round's has its go.
    return contract(of).state === "accepted" || again.has(of);
  };
  // Whether the shape of the code of a part, a subpart, or a step's plan has its go, with that
  // of every subpart under it.
  const shaping = new Set<string>();
  const shaped = (of: string): boolean => {
    const row = steps.get(of);
    if (row && !row.sub) return shape(row.under).state === "accepted";
    if (!row && !parts.has(of)) return true;
    if (!row && (shapes.get(of)?.prior ?? null) !== null) return true;
    if (shaping.has(of)) return false;
    shaping.add(of);
    const rows = under(of);
    const done =
      rows.length > 0 &&
      rows.every((each) => rowApproved(each) && (!each.sub || shaped(each.id))) &&
      (rows.every((each) => each.sub) || shape(of).state === "accepted");
    shaping.delete(of);
    return done;
  };
  // A row is built once its own state says so; a row that was dropped holds nothing back.
  const states = new Map<string, StepState>();
  const approvedAbove = (of: string): boolean => {
    if (!contractApproved(of)) return false;
    const row = steps.get(of);
    return !row || (rowApproved(row) && approvedAbove(row.under));
  };
  const stateFor = (step: KeptStep): StepState => {
    if (step.sub) {
      const rows = currentRows(step.id);
      if (step.approvedContract !== null && complete(rows, (each) => built(each.id)))
        return "built";
      if (!rowApproved(step)) return "draft";
      return rows.some(rowApproved) ? "building" : "planning";
    }
    if (!rowApproved(step)) return "draft";
    const held = () =>
      holdsOf(step.id).build.length > 0 ||
      !approvedAbove(step.under) ||
      shape(step.under).state !== "accepted";
    return stateOf(step, held, waits(step.part).includes("step"));
  };
  const built = (id: string): boolean => {
    const step = steps.get(id);
    if (!step) {
      if (!parts.has(id)) return true;
      // Each later round starts after the preceding round has been built.
      return again.has(id) || complete(currentRows(id), (each) => built(each.id));
    }
    const known = states.get(id);
    if (known !== undefined) return known === "built";
    // Guards against a ring of rows, which the server refuses when a row is named.
    states.set(id, "waits");
    const state = stateFor(step);
    states.set(id, state);
    return state === "built";
  };
  const holdsOf = (of: string): Holds => {
    const hold = ({ on, of: needed }: Need): Hold => ({ on, name: nameOf(on), of: needed });
    const needs = needsOf(of);
    return {
      plan: needs
        .filter((need) => !promised(need.on) || (need.of === "built-first" && !built(need.on)))
        .map(hold),
      shape: needs.filter((need) => need.of !== "contract" && !shaped(need.on)).map(hold),
      build: needs
        .filter((need) => (need.of === "built" || need.of === "built-first") && !built(need.on))
        .map(hold),
    };
  };
  const planFor = (of: string, part: string, parent: string | null, depth: number): Plan[] => {
    const row = steps.get(of);
    // The plan of a part lists the rows of its round; a subpart's lists all of its own.
    const round = row ? 0 : roundOf(of);
    const asked = waitingFor("plan", of);
    const all = under(of).map(
      ({ approvedContract: _approvedContract, revision: _revision, by: _by, ...step }): Step => {
        built(step.id);
        return { ...step, state: states.get(step.id) ?? "draft" };
      },
    );
    const own = all.filter((step) => inRound(of, step));
    const givers = currentRows(of).filter(rowApproved);
    const rounds = again.get(of) ?? [];
    const plan: Plan = {
      of,
      part,
      name: row?.name ?? parts.get(of)?.name ?? "",
      text: row?.text ?? parts.get(of)?.text ?? "",
      parent,
      depth,
      task: row ? row.task : (roots.get(of) ?? null),
      steps: own,
      by: givers.at(-1)?.by ?? null,
      proposal: asked?.[0] ?? null,
      must: asked?.[1].must ?? null,
      hers: currentRows(of).some((step) => step.by === "person") || hers.has(`plan:${of}`),
      leaves: asked?.[1].leaves ?? [],
      lineNotes: asked?.[1].lineNotes ?? [],
      contract: contract(of),
      shape: shape(of),
      needs: row?.needs ?? parts.get(of)?.needs ?? [],
      holds: holdsOf(of),
      round: Math.max(round, 1),
      again: rounds.at(-1) ?? null,
      earlier: earlierRounds(rounds, all),
      state: complete(own, (step) => step.state === "built")
        ? "built"
        : asked
          ? "proposed"
          : own.some((step) => step.state !== "draft")
            ? "building"
            : "planning",
    };
    return [
      plan,
      ...all
        .filter((step) => step.sub && steps.get(step.id)?.approvedContract != null)
        .flatMap((step) => planFor(step.id, part, of, depth + 1)),
    ];
  };
  const plansNow = (): Plan[] => {
    states.clear();
    return [...roots.keys()].flatMap((part) => planFor(part, part, null, 0));
  };
  const planning = (): Planning => {
    const plans = plansNow();
    const partOf = (of: string) => steps.get(of)?.part ?? of;
    const maps = roadmapsOf(events);
    const done = (part: string) => planOn(plans, part)?.state === "built";
    const holding = reworkGoing(maps, done);
    return {
      plans,
      decisions: [...decided.values()].map((decision) => ({
        ...decision,
        part: partOf(decision.of),
        depends: (
          touches.get(decision.id) ??
          under(decision.of)
            .filter((step) => decision.level !== "shape" || !step.sub)
            .map((step) => step.id)
        ).filter((row) => steps.has(row)),
      })),
      waits,
      paused,
      names: new Map([
        ...[...parts].map(([id, part]) => [id, part.name] as const),
        ...[...steps].map(([id, step]) => [id, step.name] as const),
      ]),
      needs: needsOf,
      proposalRevision: revisionOf,
      currentProposal,
      completionRows: (of) => currentRows(of).map((row) => row.id),
      holds: holdsOf,
      contracts: new Map(
        [...new Set([...parts.keys(), ...contracts.keys()])].map((of) => [of, contract(of)]),
      ),
      questions: (of, owner) => questionsOf(events, of, owner),
      roadmaps: maps,
      holding,
      heldBy: (part) => (maps.of(part) === FEATURES ? holding : null),
      roadmapState: (roadmap) => roadmapState(maps, done, roadmap),
    };
  };
  return {
    add,
    plans: plansNow,
    planning,
  };
}

// Every plan of a chat.
export const plansOf = (events: readonly Listed[]): readonly Plan[] => planningOf(events).plans;

// The rows of every plan by their IDs, those of earlier rounds too.
export const stepsOf = (plans: readonly Plan[]): ReadonlyMap<string, Step> =>
  new Map(
    plans.flatMap((plan) =>
      [...plan.earlier.flatMap((round) => round.steps), ...plan.steps].map((step) => [
        step.id,
        step,
      ]),
    ),
  );

// The plan of a part or of a subpart.
export const planOn = (plans: readonly Plan[], of: string): Plan | undefined =>
  plans.find((plan) => plan.of === of);

// The steps that can be built now, in the order of the plans and of their rows.
export const readySteps = (plans: readonly Plan[]): readonly Step[] =>
  plans.flatMap((plan) => plan.steps.filter((step) => step.state === "ready"));

function complete<T>(rows: readonly T[], built: (row: T) => boolean): boolean {
  return rows.length > 0 && rows.every(built);
}

// Whether giving `of` these needs would close a ring. `under` is the plan of a prospective row.
export function ringWith(
  planning: Planning,
  of: string,
  needs: readonly Need[],
  under?: string,
): boolean {
  const descendants = new Set<string>();
  const collect = (id: string) => {
    for (const row of planning.completionRows(id)) {
      if (descendants.has(row)) continue;
      descendants.add(row);
      collect(row);
    }
  };
  collect(of);
  const seen = new Set<string>();
  const reaches = (from: string, completion: boolean): boolean => {
    if (from === of || (completion && descendants.has(from))) return true;
    const key = JSON.stringify([from, completion]);
    if (seen.has(key)) return false;
    seen.add(key);
    return (
      (completion &&
        (from === under || planning.completionRows(from).some((row) => reaches(row, true)))) ||
      planning.needs(from).some(follows)
    );
  };
  const follows = (need: Need) =>
    reaches(need.on, need.of === "built" || need.of === "built-first");
  return needs.some(follows);
}
