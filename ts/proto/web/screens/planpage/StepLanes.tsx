import { useRef, useState } from "preact/hooks";
import { lineMark } from "../../../shared/lines.ts";
import type { NeedOf } from "../../../shared/planCalls.ts";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { STEP_WORDS } from "../plan/words.ts";
import { type LaneCard, lanesOf, type Outside } from "./lanes.ts";
import { useTieLines } from "./useTieLines.ts";

// How a line draws each kind of need: what another one promises, its shape of the code, or it
// built.
const DASH: Readonly<Record<NeedOf, string | undefined>> = {
  contract: "2 4",
  shape: "7 4",
  built: undefined,
};
const NEED_WORDS: Readonly<Record<NeedOf, string>> = {
  built: "Needs it built",
  shape: "Needs its shape of the code",
  contract: "Needs its contract",
};
// What a row needs of something of another part, as its box at the edge says it.
const NEEDED: Readonly<Record<NeedOf, string>> = {
  built: "Needed built",
  shape: "Its shape of the code is needed",
  contract: "Its contract is needed",
};

function Card({ card, hot, onHot }: { readonly card: LaneCard } & Hover) {
  const { step, number } = card;
  const words = STEP_WORDS[step.state];
  return (
    <a
      class="lane-card"
      href={`#row-${step.id}`}
      data-lane={step.id}
      data-state={step.state}
      data-hot={hot === step.id ? "" : undefined}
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

// The rows laid out by what they wait for: from left to right, each row right of every row it
// needs, rows that can be built at the same time in one column, and what another part must give
// at the left edge. A curved line runs from what is needed to the row that needs it.
export function StepLanes({
  planning,
  plan,
}: {
  readonly planning: Planning;
  readonly plan: Plan;
}) {
  const area = useRef<HTMLDivElement>(null);
  const [hot, setHot] = useState<string | null>(null);
  const lanes = lanesOf(planning, plan);
  const drawn = useTieLines(area, lanes.ties);
  if (plan.steps.length === 0) return null;
  return (
    <figure class="lanes" aria-label="Rows by what they wait for">
      <div class="lanes-scroll">
        <div class="lanes-area" ref={area}>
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
            {drawn.lines.map(({ tie, d }) => (
              <path
                key={`${tie.from}>${tie.to}:${tie.of}`}
                d={d}
                stroke-dasharray={DASH[tie.of]}
                data-hot={hot !== null && (tie.from === hot || tie.to === hot) ? "" : undefined}
                marker-end="url(#lane-arrow)"
              />
            ))}
          </svg>
          {lanes.outside.length > 0 && (
            <div class="lane-column lane-column-outside">
              <p class="lane-column-head">Of other parts</p>
              {lanes.outside.map((need) => (
                <OutsideBox key={need.key} need={need} />
              ))}
            </div>
          )}
          {lanes.columns.map((column, at) => (
            <div class="lane-column" key={column[0]?.step.id ?? at}>
              <p class="lane-column-head">
                {at === 0 ? "Column 1 · needs no other row" : `Column ${at + 1}`}
              </p>
              {column.map((card) => (
                <Card key={card.step.id} card={card} hot={hot} onHot={setHot} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <figcaption class="plan-legend lanes-legend">
        <span>Rows in one column can be built at the same time.</span>
        {(Object.keys(NEED_WORDS) as NeedOf[]).map((of) => (
          <span key={of} class="lanes-key">
            <svg width="28" height="8" aria-hidden="true">
              <path d="M 0 4 L 28 4" stroke-dasharray={DASH[of]} />
            </svg>
            {NEED_WORDS[of]}
          </span>
        ))}
        <span>* only part of the line</span>
      </figcaption>
    </figure>
  );
}
