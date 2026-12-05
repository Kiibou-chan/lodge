// A shape of the code as the page draws it: its names, the lines from each name to what it uses,
// the order of its files from user to used, and the names that many others use.
import { type Plan, stepsOf } from "./plans.ts";
import {
  bareName,
  type Holds,
  outsideKey,
  type Resolved,
  resolverOf,
  type Target,
  thingKey,
  typeOf,
} from "./shapeRefs.ts";
import type { Field, ShapeThing, Signature, ThingKind, ThingState } from "./shapeTypes.ts";

// A name that at least this many others use is a hub, whose lines show only once it is picked.
const HUB_AT = 4;

export interface Name {
  readonly key: string;
  // own: a thing of this shape. other: a thing of another plan's shape. outside: outside the code.
  readonly side: Target["side"];
  readonly path: string | null;
  readonly name: string;
  readonly bare: string;
  readonly text: string;
  readonly kind: ThingKind | null;
  readonly state: ThingState | null;
  readonly step: string | null;
  readonly fields: readonly Field[];
  // Where a data thing is kept; null where it is passed around.
  readonly stored: string | null;
  // What a name that another step or part uses promises; null where it has no signature.
  readonly signature: Signature | null;
  // For a thing of another plan's shape: that plan, its name, and whether the thing is built.
  readonly plan: string | null;
  readonly planName: string | null;
  readonly built: boolean;
}
// A field whose type names another thing, from the thing that has the field.
interface FieldLine {
  readonly from: string;
  readonly field: string;
  readonly to: string;
  readonly how: Holds;
}
// A line from a name to one it uses; takes and returns name a data thing it takes or gives back.
// back: it runs against the order of the files.
export interface Line {
  readonly key: string;
  readonly from: string;
  readonly to: string;
  readonly how: "uses" | "takes" | "returns";
  readonly back: boolean;
}
export interface FileBox {
  readonly path: string;
  readonly state: "new" | "changed";
  readonly names: readonly string[];
  // Its column, counted from the left: a file stands left of the files it uses.
  readonly column: number;
}
export interface ShapeGraph {
  readonly names: ReadonlyMap<string, Name>;
  // The files in order of their columns, and the names of other plans and outside the code.
  readonly files: readonly FileBox[];
  readonly edge: readonly string[];
  readonly lines: readonly Line[];
  readonly held: readonly FieldLine[];
  readonly hubs: ReadonlySet<string>;
  // Whether the shape says what uses what at all.
  readonly reported: boolean;
  readonly resolve: (ref: string) => Resolved;
}

const HOWS = ["uses", "takes", "returns"] as const;

// The order of files from user to used: a ring of files is cut at the first line that closes it,
// and each file then stands one column right of the furthest file that uses it.
export function columnsOf(paths: readonly string[], edges: readonly (readonly [string, string])[]) {
  const out = new Map(paths.map((path) => [path, [] as string[]]));
  for (const [from, to] of edges) if (from !== to) out.get(from)?.push(to);
  const state = new Map<string, "open" | "done">();
  const order: string[] = [];
  const kept = new Map(paths.map((path) => [path, [] as string[]]));
  const visit = (path: string) => {
    state.set(path, "open");
    for (const to of out.get(path) ?? []) {
      if (state.get(to) === "open") continue;
      kept.get(path)?.push(to);
      if (!state.has(to)) visit(to);
    }
    state.set(path, "done");
    order.push(path);
  };
  for (const path of paths) if (!state.has(path)) visit(path);
  const column = new Map(paths.map((path) => [path, 0]));
  for (const path of order.reverse())
    for (const to of kept.get(path) ?? [])
      column.set(to, Math.max(column.get(to) ?? 0, (column.get(path) ?? 0) + 1));
  return column;
}

// The graph of the shape of one plan, with what it names of the other plans.
export function shapeGraph(plan: Plan, plans: readonly Plan[]): ShapeGraph {
  const { files, outside } = plan.shape;
  const others = plans.filter((each) => each.of !== plan.of && each.shape.files.length > 0);
  const resolve = resolverOf(
    files,
    outside,
    others.map((each) => ({ of: each.of, files: each.shape.files })),
  );
  const steps = stepsOf(plans);
  const names = new Map<string, Name>();
  const base = {
    fields: [],
    stored: null,
    signature: null,
    plan: null,
    planName: null,
    built: false,
    kind: null,
    state: null,
    step: null,
  };
  for (const file of files)
    for (const thing of file.things)
      names.set(thingKey(file.path, thing.name), {
        ...base,
        key: thingKey(file.path, thing.name),
        side: "own",
        path: file.path,
        name: thing.name,
        bare: bareName(thing.name),
        text: thing.text,
        kind: thing.kind ?? null,
        state: thing.state ?? (file.state === "new" ? "new" : null),
        step: thing.step ?? null,
        fields: thing.fields ?? [],
        stored: thing.stored ?? null,
        signature: thing.signature ?? null,
      });
  for (const each of outside)
    names.set(outsideKey(each.name), {
      ...base,
      key: outsideKey(each.name),
      side: "outside",
      path: null,
      name: each.name,
      bare: each.name,
      text: each.text,
    });
  // A thing of another plan's shape takes its place among the names once something names it.
  const reach = (target: Target) => {
    if (target.side !== "other" || names.has(target.key)) return;
    const owner = others.find((each) => each.of === target.plan);
    const thing = owner?.shape.files
      .find((each) => each.path === target.path)
      ?.things.find((each) => each.name === target.name);
    const step = thing?.step ? steps.get(thing.step) : undefined;
    names.set(target.key, {
      ...base,
      key: target.key,
      side: "other",
      path: target.path,
      name: target.name,
      bare: bareName(target.name),
      text: thing?.text ?? "",
      kind: thing?.kind ?? null,
      fields: thing?.fields ?? [],
      stored: thing?.stored ?? null,
      signature: thing?.signature ?? null,
      plan: target.plan,
      planName: owner?.name ?? target.plan,
      built: step ? step.state === "built" : owner?.state === "built",
    });
  };
  const lines: Omit<Line, "back">[] = [];
  const held: FieldLine[] = [];
  for (const file of files)
    for (const thing of file.things) {
      const from = thingKey(file.path, thing.name);
      for (const how of HOWS)
        for (const ref of refsOf(thing, how)) {
          const found = resolve(ref);
          if (!("target" in found)) continue;
          reach(found.target);
          if (from !== found.target.key)
            lines.push({
              key: `${from}>${how}>${found.target.key}`,
              from,
              to: found.target.key,
              how,
            });
        }
      for (const field of thing.fields ?? []) {
        const type = typeOf(field.type, resolve);
        if (!type || type.target.side === "outside") continue;
        reach(type.target);
        held.push({ from, field: field.name, to: type.target.key, how: type.how });
      }
    }
  const fileOf = (key: string) => names.get(key)?.path ?? null;
  const own = (key: string) => names.get(key)?.side === "own";
  const column = columnsOf(
    files.map((file) => file.path),
    lines.flatMap((line) =>
      own(line.from) && own(line.to) ? [[fileOf(line.from) ?? "", fileOf(line.to) ?? ""]] : [],
    ),
  );
  const columnOf = (key: string) => column.get(fileOf(key) ?? "") ?? 0;
  const drawn = lines.map((line) => ({
    ...line,
    back:
      own(line.to) &&
      fileOf(line.from) !== fileOf(line.to) &&
      columnOf(line.to) <= columnOf(line.from),
  }));
  const users = new Map<string, Set<string>>();
  for (const line of drawn) users.set(line.to, (users.get(line.to) ?? new Set()).add(line.from));
  return {
    names,
    files: files
      .map((file) => ({
        path: file.path,
        state: file.state,
        names: file.things.map((thing) => thingKey(file.path, thing.name)),
        column: column.get(file.path) ?? 0,
      }))
      .sort((one, two) => one.column - two.column),
    edge: [...names.values()].filter((name) => name.side !== "own").map((name) => name.key),
    lines: drawn,
    held,
    hubs: new Set([...users].filter(([, by]) => by.size >= HUB_AT).map(([key]) => key)),
    reported: lines.length > 0,
    resolve,
  };
}

const refsOf = (thing: ShapeThing, how: (typeof HOWS)[number]) => thing[how] ?? [];

// What a name uses, and what uses it.
export const usesOf = (graph: ShapeGraph, key: string) =>
  graph.lines.filter((line) => line.from === key);
export const usersOf = (graph: ShapeGraph, key: string) =>
  graph.lines.filter((line) => line.to === key);
