import type { BuildView } from "../../../shared/build.ts";
import type { Plan, Step } from "../../../shared/plans.ts";
import { byLine, type LineTests, type TestOf, type TestState, testsOf } from "./testLines.ts";

const STATE_WORDS: Readonly<Record<TestState, string>> = {
  passes: "Passes",
  fails: "Fails",
  written: "Not run since it was written",
};

function Chips({ tests }: { readonly tests: readonly TestOf[] }) {
  return (
    <ul class="test-chips">
      {tests.map((test) => (
        <li
          key={test.name}
          class="test-chip"
          data-state={test.state}
          aria-label={`${test.name}: ${STATE_WORDS[test.state]}`}
          title={`${STATE_WORDS[test.state]}${test.thing ? ` · tests ${test.thing}` : ""}`}
        >
          <span class="test-mark" aria-hidden="true" />
          {test.name}
        </li>
      ))}
    </ul>
  );
}

function LineRow({ row }: { readonly row: LineTests }) {
  return (
    <li class="test-line" data-of-step={row.ofStep || undefined}>
      <span class="test-line-number">L{row.line}</span>
      <span class="test-line-text">{row.text}</span>
      {row.tests.length > 0 ? (
        <Chips tests={row.tests} />
      ) : (
        <span class="test-none" data-of-step={row.ofStep || undefined}>
          {row.ofStep ? "No test" : "No test in this build"}
        </span>
      )}
    </li>
  );
}

interface Props {
  readonly view: BuildView;
  readonly plan: Plan;
  readonly step: Step | undefined;
}
// Each line of the plan's contract with the tests that stand for it and whether they pass: the
// lines the step works on first, a line of the step with no test marked.
export function TestsByLine({ view, plan, step }: Props) {
  const tests = testsOf(view);
  const own = (step?.lines ?? []).filter((each) => each.part === undefined).map((l) => l.line);
  const { rows, loose } = byLine(plan.contract.lines, own, tests);
  const mine = rows.filter((row) => row.ofStep || row.tests.length > 0);
  const rest = rows.filter((row) => !row.ofStep && row.tests.length === 0);
  if (tests.length === 0 && mine.length === 0)
    return <p class="meta">The builder has named no tests yet. They show here once it does.</p>;
  return (
    <div class="tests-by-line">
      <p class="test-legend meta">
        {(["passes", "fails", "written"] as const).map((state) => (
          <span key={state} class="test-chip" data-state={state}>
            <span class="test-mark" aria-hidden="true" />
            {STATE_WORDS[state]}
          </span>
        ))}
      </p>
      <ol class="test-lines">
        {mine.map((row) => (
          <LineRow key={row.line} row={row} />
        ))}
        {loose.length > 0 && (
          <li class="test-line">
            <span class="test-line-number">–</span>
            <span class="test-line-text meta">For what the step builds, and no line</span>
            <Chips tests={loose} />
          </li>
        )}
      </ol>
      {rest.length > 0 && (
        <details class="test-rest">
          <summary class="meta">
            {rest.length === 1
              ? "1 line other steps work on"
              : `${rest.length} lines other steps work on`}
          </summary>
          <ol class="test-lines">
            {rest.map((row) => (
              <LineRow key={row.line} row={row} />
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
