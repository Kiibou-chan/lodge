// The plans of a project's parts as its chat's list of calls gives them. The server and the page
// both read them from here, so that they cannot differ.
import {
  type ContractLine,
  DEFAULT_WAITS,
  type Elsewhere,
  isCall,
  type Level,
  type Listed,
  type MustWait,
  type ShapeFile,
} from "./planCalls.ts";

export type { PlanCall, StepNote } from "./planCalls.ts";

type Who = "person" | "session";
// draft: named, without a go. planning: a subpart whose own plan has no go yet. waits: a row
// before it is not built, or its plan's shape of the code has no go. ready: nothing holds it.
// building: a builder is on it, or rows of a subpart are left to build. asks: its builder asked
// something or failed. look: built, and the author looks at it before the steps after it start.
type StepState = "draft" | "planning" | "waits" | "ready" | "building" | "asks" | "look" | "built";
// What happened to a step while it was built, in order. reopened: a decision it depends on was
// overturned, so it is built again.
export type Run =
  | { readonly kind: "started" | "stopped" | "accepted" | "reopened"; readonly at: string }
  | { readonly kind: "back"; readonly at: string; readonly text: string }
  | {
      readonly kind: "built" | "asks" | "failed";
      readonly at: string;
      readonly text: string;
      readonly files: readonly string[];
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
  readonly after: readonly string[];
  readonly look: boolean;
  // The task the go made for it.
  readonly task: string | null;
  readonly state: StepState;
  readonly runs: readonly Run[];
  // What a check found about it when its plan was proposed.
  readonly notes: readonly string[];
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
  // fresh: the line was not there at the go named in `since`.
  readonly lines: readonly (ContractLine & { readonly fresh: boolean })[];
  readonly elsewhere: readonly Elsewhere[];
  // The last go the lines are compared with: of the roadmap, of the plan above, or of the contract.
  readonly since: "roadmap" | "plan" | "contract" | null;
}
interface Shape extends Gate {
  readonly files: readonly ShapeFile[];
}
// planning: started, and no row has a go. proposed: rows wait for the author's go. building: rows
// are left to build. built: every row is built.
type PlanState = "planning" | "proposed" | "building" | "built";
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
  readonly contract: Contract;
  readonly shape: Shape;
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
  // The names of the project's parts.
  readonly names: ReadonlyMap<string, string>;
  // The contract of each part and of each subpart, planned or not.
  readonly contracts: ReadonlyMap<string, Contract>;
}

type KeptStep = Omit<Step, "state"> & { readonly accepted: boolean; readonly by: Who | null };
interface KeptGate<T> {
  now: T;
  // What had the go that stands, as text to compare with.
  accepted: string | null;
  by: Who | null;
  hers: boolean;
}
interface KeptContract
  extends KeptGate<{ lines: readonly ContractLine[]; elsewhere: readonly Elsewhere[] }> {
  base: readonly string[] | null;
  since: Contract["since"];
}
type Open = { operation: string; of: string; leaves: readonly string[]; must: MustWait | null };
const GATED = ["contract", "plan", "shape"];

function stateOf(step: KeptStep, held: boolean, looks: boolean): StepState {
  if (!step.accepted) return "draft";
  const last = step.runs.at(-1);
  switch (last?.kind) {
    case "started":
      return "building";
    case "asks":
    case "failed":
      return "asks";
    case "built":
      return step.look || looks ? "look" : "built";
    case "accepted":
      return "built";
    default:
      return held ? "waits" : "ready";
  }
}

// Everything the chat's list says about planning: plans, decisions, and what the author chose.
export function planningOf(events: readonly Listed[]): Planning {
  const parts = new Map<string, { name: string; text: string }>();
  const roots = new Map<string, string>();
  const steps = new Map<string, KeptStep>();
  const contracts = new Map<string, KeptContract>();
  const shapes = new Map<string, KeptGate<readonly ShapeFile[]>>();
  const decided = new Map<string, Omit<Decision, "depends" | "part">>();
  const touches = new Map<string, readonly string[] | undefined>();
  const open = new Map<string, Open>();
  const roadmaps = new Set<string>();
  const hers = new Set<string>();
  const waiting = new Map<string, readonly Level[]>();
  const paused = new Set<string>();
  const change = (id: string, how: (step: KeptStep) => KeptStep) => {
    const step = steps.get(id);
    if (step) steps.set(id, how(step));
  };
  const ran = (id: string, run: Run) =>
    change(id, (step) => ({ ...step, runs: [...step.runs, run] }));
  const under = (of: string) => [...steps.values()].filter((step) => step.under === of);
  const contractOf = (of: string): KeptContract => {
    const kept = contracts.get(of) ?? {
      now: { lines: [], elsewhere: [] },
      accepted: null,
      by: null,
      hers: false,
      base: null,
      since: null,
    };
    contracts.set(of, kept);
    return kept;
  };
  const shapeOf = (of: string) => {
    const kept = shapes.get(of) ?? { now: [], accepted: null, by: null, hers: false };
    shapes.set(of, kept);
    return kept;
  };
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
    if (!keep) change(id, (each) => ({ ...each, accepted: false, by: null }));
    if (step.sub) for (const inner of under(id)) reopen(inner.id, at, keep);
  };
  for (const event of events) {
    const { id, at } = event;
    if (isCall(event, "part")) parts.set(id, { name: event.name, text: event.text });
    else if (isCall(event, "part-edit")) {
      const before = parts.get(event.part);
      if (before)
        parts.set(event.part, {
          name: event.name ?? before.name,
          text: event.text ?? before.text,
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
        after: event.after ?? [],
        look: event.look === true,
        task: null,
        accepted: false,
        by: null,
        runs: [],
        notes: [],
      });
    else if (isCall(event, "step-edit")) {
      const { name, text, shows, records, after, look } = event;
      change(event.step, (before) => ({
        ...before,
        ...(name !== undefined ? { name } : {}),
        ...(text !== undefined ? { text } : {}),
        ...(shows !== undefined ? { shows } : {}),
        ...(records !== undefined ? { records } : {}),
        ...(after !== undefined ? { after } : {}),
        ...(look !== undefined ? { look } : {}),
        notes: [],
      }));
    } else if (isCall(event, "step-drop")) {
      steps.delete(event.step);
      for (const each of steps.values())
        if (each.after.includes(event.step))
          change(each.id, (step) => ({
            ...step,
            after: step.after.filter((other) => other !== event.step),
          }));
    } else if (isCall(event, "contract"))
      contractOf(event.of).now = { lines: event.lines, elsewhere: event.elsewhere ?? [] };
    else if (isCall(event, "shape")) shapeOf(event.of).now = event.files;
    else if (isCall(event, "decide")) {
      decided.set(id, {
        id,
        at,
        of: event.of,
        level: event.level,
        text: event.text,
        why: event.why,
        overturned: false,
      });
      touches.set(id, event.touches);
    } else if (isCall(event, "overturn")) {
      const decision = decided.get(event.decision);
      if (!decision || decision.overturned) continue;
      decided.set(decision.id, { ...decision, overturned: true });
      hers.add(`${decision.level}:${decision.of}`);
      const rows = touches.get(decision.id) ?? under(decision.of).map((step) => step.id);
      if (decision.level === "contract") contractOf(decision.of).accepted = null;
      // The shape of the code rests on the plan, and the plan on the contract.
      shapeOf(decision.of).accepted = null;
      for (const row of rows) reopen(row, at, decision.level === "shape");
    } else if (isCall(event, "waits")) waiting.set(event.part ?? "", event.levels);
    else if (isCall(event, "run-pause")) paused.add(event.part);
    else if (isCall(event, "run-resume")) paused.delete(event.part);
    else if (isCall(event, "propose")) {
      if (event.operation === "roadmap") roadmaps.add(id);
      if (!GATED.includes(event.operation)) continue;
      for (const [earlier, asked] of open)
        if (asked.of === event.value && asked.operation === event.operation) open.delete(earlier);
      open.set(id, {
        operation: event.operation,
        of: event.value,
        leaves: event.leaves ?? [],
        must: event.must ?? null,
      });
      if (event.operation === "plan")
        for (const step of under(event.value))
          if (!step.accepted)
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
      if (!asked) continue;
      open.delete(event.proposal);
      if (!event.accept) continue;
      const mine = event.by === "person";
      if (mine) hers.delete(`${asked.operation}:${asked.of}`);
      if (asked.operation === "contract") {
        const kept = contractOf(asked.of);
        kept.accepted = JSON.stringify(kept.now);
        kept.by = event.by;
        kept.hers ||= mine;
        based(asked.of, "contract");
      } else if (asked.operation === "shape") {
        const kept = shapeOf(asked.of);
        kept.accepted = JSON.stringify(kept.now);
        kept.by = event.by;
        kept.hers ||= mine;
      } else
        for (const step of under(asked.of)) {
          if (step.accepted) continue;
          change(step.id, (each) => ({
            ...each,
            accepted: true,
            by: event.by,
            task: event.tasks?.[each.id] ?? each.task,
            notes: [],
          }));
          if (step.sub && contractOf(step.id).base === null) based(step.id, "plan");
        }
    } else if (isCall(event, "build")) ran(event.step, { kind: "started", at });
    else if (isCall(event, "built"))
      ran(event.step, { kind: event.outcome, at, text: event.text, files: event.files });
    else if (isCall(event, "build-back")) ran(event.step, { kind: "back", at, text: event.text });
    else if (isCall(event, "build-stop")) ran(event.step, { kind: "stopped", at });
    else if (isCall(event, "step-ok")) ran(event.step, { kind: "accepted", at });
  }

  const waits = (part: string) => waiting.get(part) ?? waiting.get("") ?? DEFAULT_WAITS;
  const waitingFor = (operation: string, of: string) =>
    [...open].find(([, asked]) => asked.operation === operation && asked.of === of);
  const gate = <T>(kept: KeptGate<T>, level: string, of: string, empty: boolean): Gate => {
    const asked = waitingFor(level, of);
    return {
      state: asked
        ? "proposed"
        : kept.accepted !== null && kept.accepted === JSON.stringify(kept.now)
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
    return {
      ...gate(kept, "contract", of, kept.now.lines.length === 0),
      lines: kept.now.lines.map((line) => ({
        ...line,
        fresh: kept.base !== null && !kept.base.includes(line.text),
      })),
      elsewhere: kept.now.elsewhere,
      since: kept.since,
    };
  };
  const shape = (of: string): Shape => {
    const kept = shapeOf(of);
    return { ...gate(kept, "shape", of, kept.now.length === 0), files: kept.now };
  };
  // A row is built once its own state says so; a row that was dropped holds nothing back.
  const states = new Map<string, StepState>();
  const stateFor = (step: KeptStep): StepState => {
    if (!step.accepted) return "draft";
    if (step.sub) {
      const going = under(step.id).filter((each) => each.accepted);
      if (going.length === 0) return "planning";
      return going.every((each) => built(each.id)) ? "built" : "building";
    }
    // What holds a step: a row before it or before a subpart above it, or a shape without a go.
    const above = (id: string): readonly string[] => {
      const row = steps.get(id);
      return row ? [...row.after, ...above(row.under)] : [];
    };
    const held = !above(step.id).every(built) || shape(step.under).state !== "accepted";
    return stateOf(step, held, waits(step.part).includes("step"));
  };
  const built = (id: string): boolean => {
    const step = steps.get(id);
    if (!step) return true;
    const known = states.get(id);
    if (known !== undefined) return known === "built";
    // Guards against a ring of rows, which the server refuses when a row is named.
    states.set(id, "waits");
    const state = stateFor(step);
    states.set(id, state);
    return state === "built";
  };
  const planFor = (of: string, part: string, parent: string | null, depth: number): Plan[] => {
    const row = steps.get(of);
    const own = under(of).map(({ accepted: _accepted, by: _by, ...step }): Step => {
      built(step.id);
      return { ...step, state: states.get(step.id) ?? "draft" };
    });
    const asked = waitingFor("plan", of);
    const going = own.filter((step) => step.state !== "draft");
    const givers = under(of).filter((step) => step.accepted);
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
      hers: givers.some((step) => step.by === "person") || hers.has(`plan:${of}`),
      leaves: asked?.[1].leaves ?? [],
      contract: contract(of),
      shape: shape(of),
      state: asked
        ? "proposed"
        : going.length === 0
          ? "planning"
          : going.every((step) => step.state === "built")
            ? "built"
            : "building",
    };
    return [
      plan,
      ...own
        .filter((step) => step.sub && step.state !== "draft")
        .flatMap((step) => planFor(step.id, part, of, depth + 1)),
    ];
  };
  const plans = [...roots.keys()].flatMap((part) => planFor(part, part, null, 0));
  const partOf = (of: string) => steps.get(of)?.part ?? of;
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
    names: new Map([...parts].map(([id, part]) => [id, part.name])),
    contracts: new Map(
      [...new Set([...parts.keys(), ...contracts.keys()])].map((of) => [of, contract(of)]),
    ),
  };
}

// Every plan of a chat.
export const plansOf = (events: readonly Listed[]): readonly Plan[] => planningOf(events).plans;

// The rows of every plan by their IDs.
export const stepsOf = (plans: readonly Plan[]): ReadonlyMap<string, Step> =>
  new Map(plans.flatMap((plan) => plan.steps.map((step) => [step.id, step])));

// The plan of a part or of a subpart.
export const planOn = (plans: readonly Plan[], of: string): Plan | undefined =>
  plans.find((plan) => plan.of === of);

// The steps that can be built now, in the order of the plans and of their rows.
export const readySteps = (plans: readonly Plan[]): readonly Step[] =>
  plans.flatMap((plan) => plan.steps.filter((step) => step.state === "ready"));

// Whether making `step` come after `after` would close a ring of rows.
export function ringWith(plans: readonly Plan[], step: string, after: readonly string[]): boolean {
  const all = stepsOf(plans);
  const seen = new Set<string>();
  const reaches = (from: string): boolean => {
    if (from === step) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return (all.get(from)?.after ?? []).some(reaches);
  };
  return after.some(reaches);
}
