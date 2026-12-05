import { useMemo, useRef, useState } from "preact/hooks";
import type { NeedOf } from "../../../shared/planCalls.ts";
import type { Plan, Planning } from "../../../shared/plans.ts";
import type { Building } from "../../api/builds.ts";
import { useWidth } from "../../parts/drawing/useWidth.ts";
import { type Lanes, lanesOf } from "./lanes.ts";
import type { Trail } from "./lineTrail.ts";
import { StepCardBody } from "./StepCard.tsx";
import { cardWidth, columnsFor, GAP, placeCards } from "./stepGrid.ts";
import { GUTTER } from "./tieRoute.ts";
import { tieId, useTiePaths } from "./useTiePaths.ts";

// How a line draws each kind of need: what another one promises, its shape of the code, or it
// built.
const DASH: Readonly<Record<NeedOf, string | undefined>> = {
  contract: "2 4",
  shape: "7 4",
  built: undefined,
  "built-first": "10 3 2 3",
};
const NEED_WORDS: Readonly<Record<NeedOf, string>> = {
  built: "Needs it built",
  shape: "Needs its shape of the code",
  contract: "Needs its contract",
  "built-first": "Needs it built before planning",
};
// What a plan needs of something of another part, as its box at the edge says it.
const NEEDED: Readonly<Record<NeedOf, string>> = {
  built: "Needed built",
  shape: "Its shape of the code is needed",
  contract: "Its contract is needed",
  "built-first": "Needed built before planning",
};

// What the whole plan needs of other parts, as one box: every step waits for it.
function WholeBox({ needs }: { readonly needs: Lanes["whole"] }) {
  return (
    <div class="lane-outside lane-whole">
      <span class="label">Needs of the whole plan</span>
      {needs.map((need) => (
        <span key={need.key} class="lane-whole-need">
          <span>
            {need.name} <span class="meta">· {NEEDED[need.of]}</span>
          </span>
          <span
            class="step-chip"
            data-done={need.ready ? "" : undefined}
            data-tone={need.ready ? undefined : "held"}
          >
            {need.ready ? "Ready" : "Not there yet"}
          </span>
        </span>
      ))}
    </div>
  );
}

// The kinds of line drawn.
function Legend({ kinds }: { readonly kinds: ReadonlySet<NeedOf> }) {
  return (
    <figcaption class="plan-legend">
      {(Object.keys(NEED_WORDS) as NeedOf[])
        .filter((of) => kinds.has(of))
        .map((of) => (
          <span key={of} class="lanes-key">
            <svg width="28" height="8" aria-hidden="true">
              <path d="M 0 4 L 28 4" stroke-dasharray={DASH[of]} />
            </svg>
            {NEED_WORDS[of]}
          </span>
        ))}
    </figcaption>
  );
}

export interface StepsProps {
  readonly project: string;
  readonly planning: Planning;
  readonly plan: Plan;
  readonly building: Building | null;
  readonly trail: Trail | null;
  readonly onPick: (line: number | null) => void;
  readonly onChanged: () => void;
}

// The steps as cards in rows by what they wait for: a step stands in the row after the last row
// of a step it needs, in number order, under the step it needs where the column is free. A line
// runs from the bottom of each step it needs to the top of the step, left out where the step's
// other needs imply it; its dashes say its kind. A narrow window has one column in row order.
export function StepLanes(props: StepsProps) {
  const { planning, plan, trail } = props;
  const { ref: frame, width } = useWidth<HTMLElement>();
  const area = useRef<HTMLOListElement>(null);
  const [hot, setHot] = useState<string | null>(null);
  const lanes = useMemo(() => lanesOf(planning, plan), [planning, plan]);
  const columns = columnsFor(width);
  const wide = columns > 1;
  const under = useMemo(() => {
    const first = new Map<string, string>();
    for (const tie of lanes.ties) if (!first.has(tie.to)) first.set(tie.to, tie.from);
    return first;
  }, [lanes]);
  const spots = placeCards(
    lanes.rows.map((row) => row.map((card) => card.step.id)),
    under,
    columns,
  );
  const alone = Math.max(0, ...[...spots.values()].map((spot) => spot.column)) === 0;
  const drawn = useTiePaths(area, lanes.ties, `${width}|${columns}|${alone}`);
  const lit = trail?.rows ?? null;
  return (
    <figure class="lanes" ref={frame} aria-label="Steps by what they wait for">
      {lanes.whole.length > 0 && <WholeBox needs={lanes.whole} />}
      <div class="step-map">
        {drawn && (
          <svg class="lanes-ties" width={drawn.width} height={drawn.height} aria-hidden="true">
            <defs>
              <marker
                id="lane-arrow"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 8 4 L 0 8 z" fill="currentColor" />
              </marker>
            </defs>
            {lanes.ties.map((tie) => {
              const d = drawn.paths.get(tieId(tie));
              return (
                d && (
                  <path
                    key={tieId(tie)}
                    d={d}
                    stroke-dasharray={DASH[tie.of]}
                    data-hot={hot !== null && (tie.from === hot || tie.to === hot) ? "" : undefined}
                    marker-end="url(#lane-arrow)"
                  />
                )
              );
            })}
          </svg>
        )}
        <ol
          class="plan-rows step-cards"
          ref={area}
          style={{
            gridTemplateColumns: wide
              ? `repeat(${columns}, ${cardWidth(width)}px)`
              : "minmax(0, 1fr)",
            columnGap: `${GAP}px`,
            paddingLeft: alone ? `${GUTTER}px` : undefined,
          }}
        >
          {lanes.rows.flat().map(({ step, number }) => {
            const spot = spots.get(step.id);
            return (
              <li
                key={step.id}
                class="plan-row step-card"
                id={`row-${step.id}`}
                data-step={step.id}
                data-state={step.state}
                data-hot={hot === step.id ? "" : undefined}
                data-lit={lit?.has(step.id) ? "" : undefined}
                data-dim={lit && !lit.has(step.id) ? "" : undefined}
                style={{
                  gridRow: (spot?.row ?? 0) + 1,
                  gridColumn: (spot?.column ?? 0) + 1,
                }}
                onMouseEnter={() => setHot(step.id)}
                onMouseLeave={() => setHot(null)}
                onFocusIn={() => setHot(step.id)}
                onFocusOut={() => setHot(null)}
              >
                <StepCardBody {...props} step={step} number={number} />
              </li>
            );
          })}
        </ol>
      </div>
      <Legend kinds={new Set(lanes.ties.map((tie) => tie.of))} />
    </figure>
  );
}
