import { useRef, useState } from "preact/hooks";
import { lineMark } from "../../../shared/lines.ts";
import type { NeedOf } from "../../../shared/planCalls.ts";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { standsInFor } from "../../../shared/standIn.ts";
import { useWidth } from "../../parts/drawing/useWidth.ts";
import { ZoomPan } from "../../parts/drawing/ZoomPan.tsx";
import { usePassed } from "../plan/passedHere.ts";
import { planStepChip } from "../plan/stepWaits.ts";
import { type LaneCard, type Lanes, lanesOf, type Outside } from "./lanes.ts";
import { tieId, useLaneLayout } from "./useLaneLayout.ts";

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
// What a row needs of something of another part, as its box at the edge says it.
const NEEDED: Readonly<Record<NeedOf, string>> = {
  built: "Needed built",
  shape: "Its shape of the code is needed",
  contract: "Its contract is needed",
  "built-first": "Needed built before planning",
};

function Card({
  card,
  plans,
  hot,
  onHot,
  lit,
  standIn,
}: {
  readonly card: LaneCard;
  readonly plans: readonly Plan[];
  readonly lit: boolean | null;
  readonly standIn: boolean;
} & Hover) {
  const { step, number } = card;
  const words = planStepChip(plans, step, usePassed());
  return (
    <a
      class="lane-card"
      href={`#row-${step.id}`}
      data-lane={step.id}
      data-state={step.state}
      data-hot={hot === step.id ? "" : undefined}
      data-lit={lit === true ? "" : undefined}
      data-dim={lit === false ? "" : undefined}
      onMouseEnter={() => onHot(step.id)}
      onMouseLeave={() => onHot(null)}
      onFocus={() => onHot(step.id)}
      onBlur={() => onHot(null)}
    >
      <span class="lane-card-head">
        <span class="part-number">{number}</span>
        {step.sub && <span class="tag">Subpart</span>}
        <span class="step-chip" data-tone={words.tone} data-done={words.done ? "" : undefined}>
          {words.text}
        </span>
        {standIn && (
          <span class="step-chip" data-tone="held">
            Built against a stand-in
          </span>
        )}
      </span>
      <span class="lane-card-name">{step.name}</span>
      {step.lines.length > 0 && (
        <span class="lane-card-lines">
          {step.lines.map(({ line, part }) => (
            <span
              key={line}
              class="plan-mark"
              title={part === undefined ? undefined : `Only: ${part}`}
            >
              {lineMark(line)}
              {part !== undefined && "*"}
            </span>
          ))}
        </span>
      )}
    </a>
  );
}

function OutsideBox({ need }: { readonly need: Outside }) {
  return (
    <span class="lane-outside" data-lane={need.key} data-ready={need.ready ? "" : undefined}>
      <span class="lane-card-name">{need.name}</span>
      <span class="meta">{NEEDED[need.of]}</span>
      <span
        class="step-chip"
        data-done={need.ready ? "" : undefined}
        data-tone={need.ready ? undefined : "held"}
      >
        {need.ready ? "Ready" : "Not there yet"}
      </span>
    </span>
  );
}

interface Hover {
  readonly hot: string | null;
  readonly onHot: (key: string | null) => void;
}

// What the whole plan needs of other parts, as one box: every row waits for it.
function WholeBox({ needs }: { readonly needs: Lanes["whole"] }) {
  return (
    <span class="lane-outside lane-whole" data-lane={WHOLE}>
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
    </span>
  );
}

const WHOLE = "whole-plan";

// The kinds of line drawn, and the mark of a line a row works on only in part where one is.
function Legend({
  kinds,
  parts,
}: {
  readonly kinds: ReadonlySet<NeedOf>;
  readonly parts: boolean;
}) {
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
      {parts && <span>* only part of the line</span>}
    </figcaption>
  );
}

// The rows laid out by what they wait for, by elkjs: from left to right, each row right of every
// row it needs, and what the whole plan and single rows need of other parts at the left edge. A
// line runs from what is needed to the row that needs it, round the cards between them; it says
// its kind by its dashes. Downwards on a narrow screen. Nothing where no row needs anything, as
// the rows' list says all the drawing would.
export function StepLanes({
  planning,
  plan,
  lit,
}: {
  readonly planning: Planning;
  readonly plan: Plan;
  // The rows that stand out, as those working on a picked contract line; null where none is.
  readonly lit: ReadonlySet<string> | null;
}) {
  const area = useRef<HTMLDivElement>(null);
  const { ref: frame, width } = useWidth<HTMLElement>();
  const [hot, setHot] = useState<string | null>(null);
  const lanes = lanesOf(planning, plan);
  const boxes = [
    ...(lanes.whole.length > 0 ? [WHOLE] : []),
    ...lanes.outside.map((need) => need.key),
    ...lanes.columns.flatMap((column) => column.map((card) => card.step.id)),
  ];
  const laid = useLaneLayout(area, frame, lanes, boxes);
  if (lanes.ties.length === 0) return null;
  const placed = (key: string) => {
    const at = laid?.at.get(key);
    return laid
      ? {
          position: "absolute",
          left: `${at?.x ?? 0}px`,
          top: `${at?.y ?? 0}px`,
          visibility: at ? undefined : "hidden",
        }
      : undefined;
  };
  const cards = (
    <div class={laid ? "lanes-placed" : "lanes-measure"} ref={area}>
      {lanes.whole.length > 0 && (
        <div style={placed(WHOLE)}>
          <WholeBox needs={lanes.whole} />
        </div>
      )}
      {lanes.outside.map((need) => (
        <div key={need.key} style={placed(need.key)}>
          <OutsideBox need={need} />
        </div>
      ))}
      {lanes.columns.flatMap((column) =>
        column.map((card) => (
          <div key={card.step.id} style={placed(card.step.id)}>
            <Card
              card={card}
              plans={planning.plans}
              hot={hot}
              onHot={setHot}
              lit={lit ? lit.has(card.step.id) : null}
              standIn={standsInFor(planning, card.step).length > 0}
            />
          </div>
        )),
      )}
    </div>
  );
  return (
    <figure class="lanes" ref={frame} aria-label="Steps by what they wait for">
      {laid ? (
        <ZoomPan room={width} width={laid.width} height={laid.height} fitted>
          <svg class="lanes-ties" width={laid.width} height={laid.height} aria-hidden="true">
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
              const d = laid.paths.get(tieId(tie));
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
          {cards}
        </ZoomPan>
      ) : (
        <>
          <p class="meta">Laying out the steps…</p>
          {cards}
        </>
      )}
      <Legend
        kinds={new Set(lanes.ties.map((tie) => tie.of))}
        parts={plan.steps.some((step) => step.lines.some(({ part }) => part !== undefined))}
      />
    </figure>
  );
}
