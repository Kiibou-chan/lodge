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

const LABEL_CHAR = 6.6;
const LEAST_GAP = 64;
const MOST_GAP = 260;
// Below this room the stages stand one under another, with room above each for the labels.
const NARROW = 640;
const DOWN_GAP = 40;
const LABEL_HIGH = 16;

interface Props {
  readonly project: string;
  readonly plan: Plan;
  readonly plans: readonly Plan[];
}
// A plan of subparts as a map: the subparts as cards in stages from left to right by what they
// need of each other (from top to bottom on a narrow screen), a line from a subpart to each one that needs it with the names that cross,
// and under it the plan's contract line by line with who carries each.
export function SubpartsView({ project, plan, plans }: Props) {
  const subparts = useMemo(() => subpartsOf(plan, plans), [plan, plans]);
  const [line, setLine] = useState<number | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const { ref, width } = useWidth<HTMLDivElement>();
  const down = width < NARROW;
  // Each line's place among the lines into the same subpart, so that their labels stand one above
  // another when the stages stand one under another.
  const nth = useMemo(() => {
    const seen = new Map<string, number>();
    return new Map(
      subparts.crossings.map((crossing) => {
        const at = seen.get(crossing.to) ?? 0;
        seen.set(crossing.to, at + 1);
        return [`${crossing.from}>${crossing.to}` as string, at] as const;
      }),
    );
  }, [subparts]);
  const most = Math.max(1, ...[...nth.values()].map((at) => at + 1));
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
      })),
      routing: "polyline",
      apart: false,
      nodeGap: 24,
      direction: down ? "down" : "right",
      // Room for the widest label, which stands before the subpart its line points to.
      columnGap: down
        ? DOWN_GAP + most * LABEL_HIGH
        : Math.min(
            MOST_GAP,
            Math.max(
              LEAST_GAP,
              ...subparts.crossings.map((each) => crossingWords(each).length * LABEL_CHAR + 40),
            ),
          ),
    }),
    [subparts, down, most],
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
              const routes = laid.edges.get(id) ?? [];
              const end = routes.at(-1)?.end;
              const d = routes
                .map((route) => curveThrough([route.start, ...route.bends, route.end]))
                .join(" ");
              const near = hover === crossing.from || hover === crossing.to;
              return (
                <g key={id} class="sub-line" data-near={near || undefined}>
                  <path class="sub-line-ink" d={d} marker-end={`url(#${arrow})`} />
                  {end && (
                    <text
                      class="sub-line-label"
                      x={down ? end.x + 8 : end.x - 12}
                      y={down ? end.y - 10 - (nth.get(id) ?? 0) * LABEL_HIGH : end.y - 6}
                      text-anchor={down ? "start" : "end"}
                    >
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
