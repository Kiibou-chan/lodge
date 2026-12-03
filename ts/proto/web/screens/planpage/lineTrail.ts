import { linesOf } from "../../../shared/lines.ts";
import type { Plan } from "../../../shared/plans.ts";
import { shapeGraph } from "../../../shared/shapeMap.ts";
import { pathsOf } from "../../../shared/shapePaths.ts";
import type { EntryHow } from "../../../shared/shapeTypes.ts";

// What serves one line of the contract, from the rows to the tests: the rows that work on it, the
// paths through the shape that start at an entry naming it with the names each reaches, and the
// tests named for it, an entry that is a test or a test that a row of the line writes.
export interface Trail {
  readonly line: number;
  readonly rows: ReadonlySet<string>;
  readonly paths: readonly {
    readonly name: string;
    readonly how: EntryHow;
    readonly reaches: readonly string[];
  }[];
  readonly tests: readonly string[];
}

export function trailOf(plan: Plan, plans: readonly Plan[], line: number): Trail {
  const rows = new Set(
    linesOf(plan)
      .find((each) => each.line === line)
      ?.rows.map((row) => row.step.id) ?? [],
  );
  const graph = shapeGraph(plan, plans);
  const bare = (key: string) => graph.names.get(key)?.bare ?? key;
  const paths = pathsOf(graph, plan.shape.entries)
    .paths.filter((path) => path.entry.lines?.includes(line))
    .map((path) => ({
      name: path.entry.name,
      how: path.entry.how,
      reaches: [...path.reaches].map(bare),
    }));
  const tests = [
    ...paths.filter((path) => path.how === "test").map((path) => path.name),
    ...plan.shape.files.flatMap((file) =>
      file.things
        .filter((thing) => thing.kind === "test" && thing.step && rows.has(thing.step))
        .map((thing) => thing.name),
    ),
  ];
  return { line, rows, paths, tests: [...new Set(tests)] };
}
