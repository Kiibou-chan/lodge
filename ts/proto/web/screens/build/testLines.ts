// The tests of a build by the line of the contract each stands for, and whether each passes now.
import type { BuildEntry, BuildView } from "../../../shared/build.ts";
import type { Plan, Step } from "../../../shared/plans.ts";

// passes or fails: as lodge ran it at the thing's or the step's latest checkpoint. written: not
// run since its checkpoint "tests", where it failed as it should.
export type TestState = "passes" | "fails" | "written";
export interface TestOf {
  readonly name: string;
  readonly thing: string | null;
  readonly lines: readonly number[];
  readonly state: TestState;
}
export interface LineTests {
  readonly line: number;
  readonly text: string;
  // Whether the step works on this line, so that a test of it is expected here.
  readonly ofStep: boolean;
  readonly tests: readonly TestOf[];
}

type Point = Extract<BuildEntry, { kind: "checkpoint" }>;
type Check = Extract<BuildEntry, { kind: "check" }>;

export function testsOf(view: BuildView): readonly TestOf[] {
  const points = view.stretches.flatMap((each) =>
    each.kind === "checkpoint" ? [{ point: each.entry, checks: each.checks }] : [],
  );
  const stateAfter = (at: number, thing: string | null): TestState => {
    const later = points
      .slice(at + 1)
      .filter(
        ({ point }) => point.point === "step" || (point.point === "thing" && point.thing === thing),
      )
      .at(-1);
    const ran = later?.checks.find((check: Check) => check.check === "tests-run");
    return !ran ? "written" : ran.outcome === "passed" ? "passes" : "fails";
  };
  const byName = new Map<string, TestOf>();
  points.forEach(({ point }: { point: Point }, at) => {
    if (point.point !== "tests") return;
    for (const test of point.tests ?? []) {
      const before = byName.get(test.name);
      byName.set(test.name, {
        name: test.name,
        thing: point.thing,
        lines: [...new Set([...(before?.lines ?? []), ...test.lines])],
        state: stateAfter(at, point.thing),
      });
    }
  });
  return [...byName.values()];
}

// Each line of the contract with its tests; `loose` holds the tests that stand for no line.
function byLine(
  lines: readonly { readonly text: string }[],
  stepLines: readonly number[],
  tests: readonly TestOf[],
) {
  const rows: LineTests[] = lines.map((line, at) => ({
    line: at + 1,
    text: line.text,
    ofStep: stepLines.includes(at + 1),
    tests: tests.filter((test) => test.lines.includes(at + 1)),
  }));
  return { rows, loose: tests.filter((test) => test.lines.length === 0) };
}

// The lines of a build's tests: `mine` the step's lines and the lines with a test, `rest` the
// lines of other steps with none; empty while the builder has named no test and the step no line.
export function stepTests(view: BuildView, plan: Plan, step: Step | undefined) {
  const tests = testsOf(view);
  const own = (step?.lines ?? []).filter((each) => each.part === undefined).map((l) => l.line);
  const { rows, loose } = byLine(plan.contract.lines, own, tests);
  const mine = rows.filter((row) => row.ofStep || row.tests.length > 0);
  const rest = rows.filter((row) => !row.ofStep && row.tests.length === 0);
  return { mine, rest, loose, empty: tests.length === 0 && mine.length === 0 };
}
