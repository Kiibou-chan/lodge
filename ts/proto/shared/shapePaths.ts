// The paths through a shape of the code: from each entry, every name it reaches, as a tree that
// keeps where it branches; and what no path reaches.
import type { Plan } from "./plans.ts";
import { unusedData } from "./shapeData.ts";
import type { Line, ShapeGraph } from "./shapeMap.ts";
import type { ShapeEntry } from "./shapeTypes.ts";

export interface PathNode {
  readonly key: string;
  readonly how: Line["how"] | "starts";
  readonly children: readonly PathNode[];
  // The name stands higher in the same tree already, with what it reaches.
  readonly again: boolean;
}
interface EntryPath {
  readonly entry: ShapeEntry;
  readonly tree: readonly PathNode[];
  // The things of this shape it reaches.
  readonly reaches: ReadonlySet<string>;
}
export interface ShapePaths {
  readonly paths: readonly EntryPath[];
  // Things of this shape that no entry reaches, where the shape has entries.
  readonly unreached: readonly string[];
  // Entries that reach no thing of this shape.
  readonly empty: readonly ShapeEntry[];
}

function treeOf(graph: ShapeGraph, entry: ShapeEntry) {
  const seen = new Set<string>();
  const grow = (key: string, how: PathNode["how"]): PathNode => {
    if (seen.has(key)) return { key, how, children: [], again: true };
    seen.add(key);
    const children = graph.lines
      .filter((line) => line.from === key)
      .map((line) => grow(line.to, line.how));
    return { key, how, children, again: false };
  };
  const starts = entry.uses.flatMap((ref) => {
    const found = graph.resolve(ref);
    return "target" in found ? [found.target.key] : [];
  });
  const tree = starts.map((key) => grow(key, "starts"));
  const reaches = new Set([...seen].filter((key) => graph.names.get(key)?.side === "own"));
  return { entry, tree, reaches };
}

export function pathsOf(graph: ShapeGraph, entries: readonly ShapeEntry[]): ShapePaths {
  const paths = entries.map((entry) => treeOf(graph, entry));
  const reached = new Set(paths.flatMap((path) => [...path.reaches]));
  return {
    paths,
    unreached:
      entries.length === 0
        ? []
        : graph.files.flatMap((file) => file.names.filter((key) => !reached.has(key))),
    empty: paths.filter((path) => path.reaches.size === 0).map((path) => path.entry),
  };
}

// What serves one line of the contract, counted from 1: the names that the paths of its entries
// reach, and the keys of the lines those paths run along.
export interface Lit {
  readonly names: ReadonlySet<string>;
  readonly lines: ReadonlySet<string>;
}
export function litBy(graph: ShapeGraph, entries: readonly ShapeEntry[], line: number): Lit {
  const names = new Set<string>();
  const lines = new Set<string>();
  const walk = (node: PathNode) => {
    names.add(node.key);
    for (const child of node.children) {
      if (child.how !== "starts") lines.add(`${node.key}>${child.how}>${child.key}`);
      walk(child);
    }
  };
  for (const entry of entries.filter((each) => each.lines?.includes(line)))
    for (const node of treeOf(graph, entry).tree) walk(node);
  return { names, lines };
}

// What the plan check finds in a shape: lines of the contract whose paths reach no name, names no
// path reaches, and data structures no name takes, returns, or holds. Lines are counted from 1.
// A shape that names no entries has none of the first two.
interface Named {
  readonly path: string;
  readonly name: string;
}
interface ShapeFindings {
  readonly lines: readonly { readonly line: number; readonly text: string }[];
  readonly names: readonly Named[];
  readonly data: readonly Named[];
}
export function shapeFindings(plan: Plan, graph: ShapeGraph): ShapeFindings {
  const { paths, unreached } = pathsOf(graph, plan.shape.entries);
  const data = unusedData(graph).map((name) => ({ path: name.path ?? "", name: name.name }));
  if (paths.length === 0) return { lines: [], names: [], data };
  return {
    data,
    lines: plan.contract.lines.flatMap((line, at) =>
      paths.some((path) => path.entry.lines?.includes(at + 1) && path.reaches.size > 0)
        ? []
        : [{ line: at + 1, text: line.text }],
    ),
    names: unreached.flatMap((key) => {
      const name = graph.names.get(key);
      return name?.path ? [{ path: name.path, name: name.name }] : [];
    }),
  };
}
