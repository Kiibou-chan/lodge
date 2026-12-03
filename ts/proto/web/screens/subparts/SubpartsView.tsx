import { useMemo, useState } from "preact/hooks";
import type { Plan } from "../../../shared/plans.ts";
import { subpartsOf } from "../../../shared/subparts.ts";
import { ArrowHead } from "../../parts/drawing/ArrowHead.tsx";
import { curveThrough } from "../../parts/drawing/routes.ts";
import { useWidth } from "../../parts/drawing/useWidth.ts";
import { ZoomPan } from "../../parts/drawing/ZoomPan.tsx";
import type { LayoutInput } from "../../parts/layout/elk.ts";
import { useLayout } from "../../parts/layout/useLayout.ts";
import { ContractCarry } from "./ContractCarry.tsx";
import { CARD_WIDTH, cardHeight, SubpartCard } from "./SubpartCard.tsx";
import { crossingWords } from "./words.ts";

const LABEL_CHAR = 6.4;
const LABEL_HEIGHT = 18;

interface Props {
  readonly project: string;
  readonly plan: Plan;
  readonly plans: readonly Plan[];
}
// A plan of subparts as a map: the subparts as cards in stages from left to right by what they
// need of each other, a line from a subpart to each one that needs it with the names that cross,
// and under it the plan's contract line by line with who carries each.
export function SubpartsView({ project, plan, plans }: Props) {
  const subparts = useMemo(() => subpartsOf(plan, plans), [plan, plans]);
  const [line, setLine] = useState<number | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const { ref, width } = useWidth<HTMLDivElement>();
  const input = useMemo(
    (): LayoutInput => ({
      nodes: subparts.cards.map((card) => ({
        id: card.step.id,
        width: CARD_WIDTH,
        height: cardHeight(card.step.name),
        column: card.stage,
      })),
      edges: subparts.crossings.map((crossing) => ({
        id: `${crossing.from}>${crossing.to}`,
        from: crossing.from,
        to: crossing.to,
        label: {
          width: Math.round(crossingWords(crossing).length * LABEL_CHAR + 12),
          height: LABEL_HEIGHT,
        },
      })),
      routing: "polyline",
      apart: false,
      nodeGap: 24,
      columnGap: 56,
    }),
    [subparts],
  );
  const { laid, error } = useLayout(input);
  const carries = (id: string) =>
    line !== null && (subparts.carried[line - 1]?.by.some((by) => by.row.id === id) ?? false);
  const arrow = `sub-arrow-${plan.of}`;
  return (
    <div class="subparts" ref={ref}>
      {error && <p class="meta">The subparts were not drawn: {error}</p>}
      {!error && !laid && <p class="meta">Drawing the subparts…</p>}
      {laid && (
        <ZoomPan room={width} width={laid.width} height={laid.height}>
          <svg width={laid.width} height={laid.height} aria-label="Subparts">
            <defs>
              <ArrowHead id={arrow} />
            </defs>
            {subparts.crossings.map((crossing) => {
              const id = `${crossing.from}>${crossing.to}`;
              const label = laid.labels.get(id);
              const d = (laid.edges.get(id) ?? [])
                .map((route) => curveThrough([route.start, ...route.bends, route.end]))
                .join(" ");
              const near = hover === crossing.from || hover === crossing.to;
              return (
                <g key={id} class="sub-line" data-near={near || undefined}>
                  <path class="sub-line-ink" d={d} marker-end={`url(#${arrow})`} />
                  {label && (
                    <text class="sub-line-label" x={label.x + 6} y={label.y + LABEL_HEIGHT - 5}>
                      {crossingWords(crossing)}
                    </text>
                  )}
                </g>
              );
            })}
            {subparts.cards.map((card) => {
              const at = laid.nodes.get(card.step.id);
              return (
                at && (
                  <g key={card.step.id} transform={`translate(${at.x} ${at.y})`}>
                    <SubpartCard
                      project={project}
                      card={card}
                      height={at.height}
                      lit={carries(card.step.id)}
                      onHover={setHover}
                    />
                  </g>
                )
              );
            })}
          </svg>
        </ZoomPan>
      )}
      <p class="meta shape-legend">
        <svg width="30" height="10" aria-hidden="true">
          <path class="legend-line" d="M 0 5 H 29" marker-end={`url(#${arrow})`} />
        </svg>
        Points to the subpart that needs it, with the names that cross. Select a subpart to open its
        plan.
      </p>
      <h3 class="subparts-head">Who carries each line of the contract</h3>
      <ContractCarry carried={subparts.carried} picked={line} onPick={setLine} hover={hover} />
    </div>
  );
}
