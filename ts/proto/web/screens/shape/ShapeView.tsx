import { useMemo, useState } from "preact/hooks";
import type { Plan } from "../../../shared/plans.ts";
import { type View, viewsOf } from "../../../shared/shapeData.ts";
import { shapeGraph } from "../../../shared/shapeMap.ts";
import { type Pick, ShapeProvider, type StepPick } from "./context.ts";
import { DataBoxes } from "./data/DataBoxes.tsx";
import { ShapeMap } from "./map/ShapeMap.tsx";
import { PickedBar } from "./PickedBar.tsx";
import { ShapeList } from "./ShapeList.tsx";
import { ShapePaths } from "./ShapePaths.tsx";
import { StepFilter } from "./StepFilter.tsx";

const VIEW_WORDS: Readonly<Record<View, string>> = { map: "Map", data: "Data", paths: "Paths" };

interface Props {
  readonly plan: Plan;
  // The chat the plan is in, or anything that gives its project and every plan of the project.
  readonly chat: {
    readonly project: string;
    readonly planning: { readonly plans: readonly Plan[] };
  };
}
// The shape of the code of one plan: the list by file, and beside it the map, the data
// structures, and the paths, which share one pick and one step.
export function ShapeView({ plan, chat }: Props) {
  const plans = chat.planning.plans;
  const graph = useMemo(() => shapeGraph(plan, plans), [plan, plans]);
  const { views, first } = viewsOf(graph, plan.shape.entries.length);
  const [pick, setPicked] = useState<Pick | null>(null);
  const [step, setStep] = useState<StepPick>("all");
  const [chosen, setView] = useState<View | null>(null);
  const view = chosen && views.includes(chosen) ? chosen : first;
  const rows = new Map([...graph.names.keys()].map((key, at) => [key, `shape-${plan.of}-${at}`]));
  const rowId = (key: string) => rows.get(key) ?? "";
  const setPick = (next: Pick | null) => {
    setPicked(next);
    if (next?.kind === "name")
      requestAnimationFrame(() =>
        document
          .getElementById(rowId(next.key))
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
  };
  const state = { project: chat.project, plan, plans, graph, pick, setPick, step, setStep, rowId };
  return (
    <ShapeProvider value={state}>
      <div class="shape-view">
        {!graph.reported && <p class="meta">The planner did not report what uses what.</p>}
        <StepFilter />
        <PickedBar />
        <div class="shape-panes" data-single={view === null || undefined}>
          <ShapeList />
          {view && (
            <div class="shape-side">
              {views.length > 1 && (
                <div class="shape-tabs" role="tablist">
                  {views.map((each) => (
                    <button
                      key={each}
                      type="button"
                      role="tab"
                      aria-selected={each === view}
                      onClick={() => setView(each)}
                    >
                      {VIEW_WORDS[each]}
                    </button>
                  ))}
                </div>
              )}
              {view === "map" && <ShapeMap />}
              {view === "data" && <DataBoxes />}
              {view === "paths" && <ShapePaths />}
            </div>
          )}
        </div>
      </div>
    </ShapeProvider>
  );
}
