import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { BuildView } from "../../../shared/build.ts";
import type { Plan, Step } from "../../../shared/plans.ts";
import { ZoomPan } from "../../parts/drawing/ZoomPan.tsx";
import { type Layout, layOut } from "../../parts/layout/elk.ts";
import { Beside } from "./Beside.tsx";
import { routePath, TRAIL_COLUMNS, type TrailNode, trailOf } from "./trail.ts";

const WIDTH = 184;
const HEIGHT = 64;
const STATE_WORDS: Readonly<Record<string, string>> = {
  passes: "Passes",
  fails: "Fails",
  written: "Not run since it was written",
};

function Node({ node }: { readonly node: TrailNode }) {
  return (
    <foreignObject width={WIDTH} height={HEIGHT}>
      <div class="trail-node" data-kind={node.kind} data-state={node.state} title={node.text}>
        <span class="trail-label">
          {node.label}
          {node.state && ` · ${STATE_WORDS[node.state] ?? node.state}`}
        </span>
        <span class="trail-text">{node.text}</span>
      </div>
    </foreignObject>
  );
}

interface Props {
  readonly view: BuildView;
  readonly plan: Plan;
  readonly step: Step;
  // What is read with the trail, beside it where the page has the room.
  readonly side: ComponentChildren;
}
// The trail from one record the step works from to its tests: the contract lines that come from
// it, the step, the names it writes, and the tests of each name, laid out left to right.
export function RecordTrail({ view, plan, step, side }: Props) {
  const [picked, setPicked] = useState(0);
  const record = view.records[picked] ?? view.records[0];
  const trail = record ? trailOf(view, plan, step, record) : null;
  const key = JSON.stringify(trail);
  const [laid, setLaid] = useState<Layout | null>(null);
  useEffect(() => {
    if (!trail) return;
    let current = true;
    void layOut({
      nodes: trail.nodes.map((node) => ({
        id: node.id,
        width: WIDTH,
        height: HEIGHT,
        column: TRAIL_COLUMNS.indexOf(node.kind),
      })),
      edges: trail.edges,
      nodeGap: 14,
      columnGap: 40,
    }).then((made) => {
      if (current) setLaid(made);
    });
    return () => {
      current = false;
    };
  }, [key]);
  if (!trail) return <p class="meta">The step names no record it works from.</p>;
  return (
    <Beside need={laid?.width ?? null} side={side}>
      {(room) => (
        <div class="record-trail">
          {view.records.length > 1 && (
            <div class="shape-tabs" role="tablist" aria-label="The record to follow">
              {view.records.map((each, at) => (
                <button
                  key={each.id}
                  type="button"
                  role="tab"
                  aria-selected={at === picked}
                  title={each.text}
                  onClick={() => setPicked(at)}
                >
                  {each.text.length > 40 ? `${each.text.slice(0, 40)}…` : each.text}
                </button>
              ))}
            </div>
          )}
          {laid ? (
            <ZoomPan room={room} width={laid.width} height={laid.height}>
              <svg
                width={laid.width}
                height={laid.height}
                aria-label="From the record to the tests"
              >
                {trail.edges.map((edge) => {
                  const routes = laid.edges.get(edge.id);
                  return (
                    routes && <path key={edge.id} class="map-line-ink" d={routePath(routes)} />
                  );
                })}
                {trail.nodes.map((node) => {
                  const at = laid.nodes.get(node.id);
                  return (
                    at && (
                      <g key={node.id} transform={`translate(${at.x} ${at.y})`}>
                        <Node node={node} />
                      </g>
                    )
                  );
                })}
              </svg>
            </ZoomPan>
          ) : (
            <p class="meta">Drawing the way from the record to its tests…</p>
          )}
        </div>
      )}
    </Beside>
  );
}
