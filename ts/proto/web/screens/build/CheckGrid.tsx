import { useState } from "preact/hooks";
import type { BuildView, CheckName } from "../../../shared/build.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { type Column, gridOf, storyOf } from "./checkGrid.ts";
import { WaitsLink } from "./WaitsMark.tsx";
import { CHECK_WORDS, OUTCOME_WORDS, pointWords } from "./words.ts";

const NOT_RUN = "Not run";

function Cell({
  column,
  check,
  picked,
  onPick,
}: {
  readonly column: Column;
  readonly check: CheckName;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  const ran = column.checks.get(check);
  if (!ran) return <td class="grid-cell" data-outcome="none" aria-label={NOT_RUN} />;
  const words = OUTCOME_WORDS[ran.outcome].text;
  return (
    <td class="grid-cell" data-outcome={ran.outcome}>
      <button
        type="button"
        aria-pressed={picked}
        aria-label={`${CHECK_WORDS[check]}, ${words}`}
        title={`${CHECK_WORDS[check]} · ${words}`}
        onClick={onPick}
      >
        <span class="grid-mark" aria-hidden="true" />
      </button>
    </td>
  );
}

function Picked({
  view,
  columns,
  at,
  check,
}: {
  readonly view: BuildView;
  readonly columns: readonly Column[];
  readonly at: number;
  readonly check: CheckName;
}) {
  const column = columns[at];
  const ran = column?.checks.get(check);
  if (!column || !ran) return null;
  const { point } = column;
  return (
    <div class="grid-picked">
      <p>
        <strong>{CHECK_WORDS[check]}</strong>
        {" at "}
        {pointWords(point.point, point.thing, point.round)}
      </p>
      <p class="meta">
        Read {ran.read} · {OUTCOME_WORDS[ran.outcome].text}
      </p>
      {ran.found.length > 0 && (
        <ul class="grid-found">
          {ran.found.map((found) => (
            <li key={found.id}>
              <p>{found.text}</p>
              <ol class="finding-story">
                {storyOf(view, columns, at, check, found).map((step) => (
                  <li key={step.kind} data-kind={step.kind}>
                    {step.kind === "waits" ? <WaitsLink view={view} id={found.id} /> : step.text}
                  </li>
                ))}
              </ol>
              <SayAbout
                about={{
                  key: `finding-${found.id}`,
                  label: "Finding",
                  text: found.text,
                  id: found.id,
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// The checks of the build as a grid: checkpoints across in the order they came, checks down, each
// cell passed, found something, could not be checked, or not run. A cell opens its findings.
export function CheckGrid({ view }: { readonly view: BuildView }) {
  const { columns, rows } = gridOf(view);
  const [pick, setPick] = useState<{ at: number; check: CheckName } | null>(null);
  if (columns.length === 0)
    return <p class="meta">The builder has reached no checkpoint yet. Its checks show here.</p>;
  return (
    <div class="check-grid">
      <div class="check-grid-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span class="meta">Check</span>
              </th>
              {columns.map(({ point }) => (
                <th key={point.id} scope="col" class="grid-point" data-kind={point.point}>
                  <span title={pointWords(point.point, point.thing, point.round)}>
                    {point.point === "step"
                      ? "The step"
                      : point.point === "tests"
                        ? `Tests of ${point.thing ?? ""}`
                        : (point.thing ?? "")}
                    {point.round > 1 ? " ↻" : ""}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((check) => (
              <tr key={check}>
                <th scope="row">{CHECK_WORDS[check]}</th>
                {columns.map((column, at) => (
                  <Cell
                    key={column.point.id}
                    column={column}
                    check={check}
                    picked={pick?.at === at && pick.check === check}
                    onPick={() =>
                      setPick(pick?.at === at && pick.check === check ? null : { at, check })
                    }
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="grid-legend meta">
        {(["passed", "found", "failed", "none"] as const).map((outcome) => (
          <span key={outcome} class="grid-cell" data-outcome={outcome}>
            <span class="grid-mark" aria-hidden="true" />
            {outcome === "none" ? NOT_RUN : OUTCOME_WORDS[outcome].text}
          </span>
        ))}
        <span>↻ the checkpoint again, after findings</span>
      </p>
      {pick && <Picked view={view} columns={columns} at={pick.at} check={pick.check} />}
    </div>
  );
}
