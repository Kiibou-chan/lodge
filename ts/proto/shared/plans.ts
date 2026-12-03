// The plans of a project's parts as its chat's list of calls gives them. The server and the page
// both read them from here, so that they cannot differ.

// The calls that make and build a plan's steps, as both sides keep them in a chat's list.
export type PlanCall =
  // The session names one step of a part's plan. The event's ID names the step from then on.
  | {
      readonly tool: "step";
      readonly part: string;
      readonly name: string;
      // What the step builds.
      readonly text: string;
      // How one sees that it is built.
      readonly shows: string;
      // The records of the part that the step builds, wholly or a portion of.
      readonly records?: readonly string[];
      // The steps that have to be built before it, of this plan or of another part's.
      readonly after?: readonly string[];
      // Whether the author looks at what was built before the steps after it start.
      readonly look?: boolean;
    }
  // A step that has no go yet was changed in place.
  | {
      readonly tool: "step-edit";
      readonly step: string;
      readonly name?: string;
      readonly text?: string;
      readonly shows?: string;
      readonly records?: readonly string[];
      readonly after?: readonly string[];
      readonly look?: boolean;
    }
  | { readonly tool: "step-drop"; readonly step: string }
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
    }
  // The author sent a step back with what to change, or answered what its builder asked.
  | { readonly tool: "build-back"; readonly step: string; readonly text: string }
  // The author stopped the builder of a step.
  | { readonly tool: "build-stop"; readonly step: string }
  // The author looked at a step that waits for her look, and it is right.
  | { readonly tool: "step-ok"; readonly step: string };

// The other calls a plan is read from, with what of them matters here.
type Read =
  | PlanCall
  | { readonly tool: "part"; readonly name: string }
  | { readonly tool: "part-edit"; readonly part: string; readonly name?: string }
  | { readonly tool: "part-plan"; readonly part: string; readonly task: string }
  | {
      readonly tool: "propose";
      readonly operation: string;
      readonly value: string;
      readonly notes?: readonly StepNote[];
      readonly leaves?: readonly string[];
    }
  | { readonly tool: "retract"; readonly proposal: string }
  | {
      readonly tool: "answer";
      readonly proposal: string;
      readonly accept: boolean;
      readonly tasks?: Readonly<Record<string, string>>;
    };
// Any event of a chat's list, as far as reading plans needs it.
interface Listed {
  readonly id: string;
  readonly at: string;
  readonly kind: string;
  readonly tool?: string;
}
const is = <T extends Read["tool"]>(
  event: Listed,
  tool: T,
): event is Listed & Extract<Read, { tool: T }> => event.kind === "call" && event.tool === tool;

// One thing a check found about a step of a proposed plan, as a sentence.
export interface StepNote {
  readonly step: string;
  readonly text: string;
}
// draft: named, without the author's go. waits: a step before it is not built. ready: nothing
// holds it. building: a builder is on it. asks: its builder asked something or failed.
// look: built, and the author looks at it before the steps after it start. built: done.
type StepState = "draft" | "waits" | "ready" | "building" | "asks" | "look" | "built";
// What happened to a step while it was built, in order.
export type Run =
  | { readonly kind: "started" | "stopped" | "accepted"; readonly at: string }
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
  readonly name: string;
  readonly text: string;
  readonly shows: string;
  readonly records: readonly string[];
  readonly after: readonly string[];
  readonly look: boolean;
  // The task the author's go made for it.
  readonly task: string | null;
  readonly state: StepState;
  readonly runs: readonly Run[];
  // What a check found about it when its plan was proposed.
  readonly notes: readonly string[];
}
// planning: the author started it, and the session works it out. proposed: it waits for her go.
// building: it has her go, and steps are left to build. built: every step is built.
type PlanState = "planning" | "proposed" | "building" | "built";
export interface Plan {
  readonly part: string;
  readonly partName: string;
  // The plan as a task of the project.
  readonly task: string;
  readonly state: PlanState;
  readonly steps: readonly Step[];
  // The proposal that waits for the author's go.
  readonly proposal: string | null;
  // The records of the part that the proposed plan leaves unbuilt.
  readonly leaves: readonly string[];
}

type Kept = Omit<Step, "state"> & { readonly accepted: boolean };

function stateOf(step: Kept, built: (id: string) => boolean): StepState {
  if (!step.accepted) return "draft";
  const last = step.runs.at(-1);
  switch (last?.kind) {
    case "started":
      return "building";
    case "asks":
    case "failed":
      return "asks";
    case "built":
      return step.look ? "look" : "built";
    case "accepted":
      return "built";
    default:
      return step.after.every(built) ? "ready" : "waits";
  }
}

// Every plan of a chat, in the order the plans were started.
export function plansOf(events: readonly Listed[]): readonly Plan[] {
  const names = new Map<string, string>();
  const tasks = new Map<string, string>();
  const steps = new Map<string, Kept>();
  // The plan proposals that wait, each with its part.
  const open = new Map<string, { part: string; leaves: readonly string[] }>();
  const change = (id: string, how: (step: Kept) => Kept) => {
    const step = steps.get(id);
    if (step) steps.set(id, how(step));
  };
  const ran = (id: string, run: Run) =>
    change(id, (step) => ({ ...step, runs: [...step.runs, run] }));
  for (const event of events) {
    const { id, at } = event;
    if (is(event, "part")) names.set(id, event.name);
    else if (is(event, "part-edit")) {
      if (event.name !== undefined) names.set(event.part, event.name);
    } else if (is(event, "part-plan")) tasks.set(event.part, event.task);
    else if (is(event, "step"))
      steps.set(id, {
        id,
        part: event.part,
        name: event.name,
        text: event.text,
        shows: event.shows,
        records: event.records ?? [],
        after: event.after ?? [],
        look: event.look === true,
        task: null,
        accepted: false,
        runs: [],
        notes: [],
      });
    else if (is(event, "step-edit")) {
      const { step, tool: _tool, ...how } = event;
      const { name, text, shows, records, after, look } = how;
      change(step, (before) => ({
        ...before,
        ...(name !== undefined ? { name } : {}),
        ...(text !== undefined ? { text } : {}),
        ...(shows !== undefined ? { shows } : {}),
        ...(records !== undefined ? { records } : {}),
        ...(after !== undefined ? { after } : {}),
        ...(look !== undefined ? { look } : {}),
        notes: [],
      }));
    } else if (is(event, "step-drop")) {
      steps.delete(event.step);
      for (const each of steps.values())
        if (each.after.includes(event.step))
          change(each.id, (step) => ({
            ...step,
            after: step.after.filter((other) => other !== event.step),
          }));
    } else if (is(event, "propose")) {
      if (event.operation !== "plan") continue;
      for (const [earlier, asked] of open) if (asked.part === event.value) open.delete(earlier);
      open.set(id, { part: event.value, leaves: event.leaves ?? [] });
      for (const step of steps.values())
        if (step.part === event.value && !step.accepted)
          change(step.id, (each) => ({
            ...each,
            notes: (event.notes ?? []).flatMap((note) =>
              note.step === each.id ? [note.text] : [],
            ),
          }));
    } else if (is(event, "retract")) open.delete(event.proposal);
    else if (is(event, "answer")) {
      const asked = open.get(event.proposal);
      if (!asked) continue;
      open.delete(event.proposal);
      if (!event.accept) continue;
      for (const step of steps.values())
        if (step.part === asked.part && !step.accepted)
          change(step.id, (each) => ({
            ...each,
            accepted: true,
            task: event.tasks?.[each.id] ?? null,
            notes: [],
          }));
    } else if (is(event, "build")) ran(event.step, { kind: "started", at });
    else if (is(event, "built"))
      ran(event.step, { kind: event.outcome, at, text: event.text, files: event.files });
    else if (is(event, "build-back")) ran(event.step, { kind: "back", at, text: event.text });
    else if (is(event, "build-stop")) ran(event.step, { kind: "stopped", at });
    else if (is(event, "step-ok")) ran(event.step, { kind: "accepted", at });
  }
  // A step is built once its own state says so; a step that was dropped holds nothing back.
  const states = new Map<string, StepState>();
  const built = (id: string): boolean => {
    const step = steps.get(id);
    if (!step) return true;
    const known = states.get(id);
    if (known !== undefined) return known === "built";
    // Guards against a ring of steps, which the server refuses when a step is named.
    states.set(id, "waits");
    const state = stateOf(step, built);
    states.set(id, state);
    return state === "built";
  };
  return [...tasks].map(([part, task]) => {
    const own = [...steps.values()]
      .filter((step) => step.part === part)
      .map(({ accepted: _accepted, ...step }): Step => {
        built(step.id);
        return { ...step, state: states.get(step.id) ?? "draft" };
      });
    const waiting = [...open].find(([, asked]) => asked.part === part);
    const going = own.filter((step) => step.state !== "draft");
    return {
      part,
      partName: names.get(part) ?? "",
      task,
      steps: own,
      proposal: waiting?.[0] ?? null,
      leaves: waiting?.[1].leaves ?? [],
      state: waiting
        ? "proposed"
        : going.length === 0
          ? "planning"
          : going.every((step) => step.state === "built")
            ? "built"
            : "building",
    };
  });
}

// The steps of every plan by their IDs.
export const stepsOf = (plans: readonly Plan[]): ReadonlyMap<string, Step> =>
  new Map(plans.flatMap((plan) => plan.steps.map((step) => [step.id, step])));

// The steps that can be built now, in the order of the plans and of their steps.
export const readySteps = (plans: readonly Plan[]): readonly Step[] =>
  plans.flatMap((plan) => plan.steps.filter((step) => step.state === "ready"));

// Whether making `step` come after `after` would close a ring of steps.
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
