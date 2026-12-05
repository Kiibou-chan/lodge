import { useMemo, useState } from "preact/hooks";
import type { Plan } from "../../../shared/plans.ts";
import { shapeChanges } from "../../../shared/shapeChanges.ts";
import { type View, viewsOf } from "../../../shared/shapeData.ts";
import { shapeGraph } from "../../../shared/shapeMap.ts";
import { litBy } from "../../../shared/shapePaths.ts";
import { SubpartsView } from "../subparts/SubpartsView.tsx";
import { ChangesLine } from "./ChangesLine.tsx";
import { type Checked, checkedNames } from "./CheckMark.tsx";
import { CodeView } from "./code/CodeView.tsx";
import { type Pick, ShapeProvider, type StepPick } from "./context.ts";
import { ShapeMap } from "./map/ShapeMap.tsx";
import { PickedBar } from "./PickedBar.tsx";

const VIEW_WORDS: Readonly<Record<View, string>> = {
  subparts: "Subparts",
  code: "Code",
  map: "Map",
};

interface Props {
  readonly plan: Plan;
  // The chat the plan is in, or anything that gives its project and every plan of the project.
  readonly chat: {
    readonly project: string;
    readonly planning: { readonly plans: readonly Plan[] };
  };
  // A line of the plan's contract, counted from 1, picked outside the shape: the views light what
  // serves it.
  readonly line?: number | null;
  // What the plan check finds, where the page shows it in full: the views then mark where each
  // finding stands instead of saying it again.
  readonly checked?: readonly Checked[];
}
// The shape of the code of one plan: the subparts, the code as an editor shows it, and the map,
// which share one pick and one step.
export function ShapeView({ plan, chat, line = null, checked }: Props) {
  const plans = chat.planning.plans;
  const graph = useMemo(() => shapeGraph(plan, plans), [plan, plans]);
  const { views, first } = viewsOf(graph, plan);
  const [pick, setPicked] = useState<Pick | null>(null);
  const [step, setStep] = useState<StepPick>("all");
  const [chosen, setView] = useState<View | null>(null);
  const view = chosen && views.includes(chosen) ? chosen : first;
  const lit = useMemo(
    () => (line === null ? null : litBy(graph, plan.shape.entries, line)),
    [graph, plan.shape.entries, line],
  );
  const changes = useMemo(
    () => shapeChanges(plan.shape.before, plan.shape.files),
    [plan.shape.before, plan.shape.files],
  );
  const rows = new Map([...graph.names.keys()].map((key, at) => [key, `shape-${plan.of}-${at}`]));
  const state = {
    project: chat.project,
    plan,
    plans,
    graph,
    pick,
    setPick: setPicked,
    step,
    setStep,
    rowId: (key: string) => rows.get(key) ?? "",
    lit,
    changes,
    checked: checked ? checkedNames(checked) : null,
  };
  const files = plan.shape.files.length > 0;
  return (
    <ShapeProvider value={state}>
      <div class="shape-view">
        {files && !graph.reported && <p class="meta">The planner did not report what uses what.</p>}
        <ChangesLine />
        <PickedBar />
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
            {view === "subparts" && (
              <SubpartsView project={chat.project} plan={plan} plans={plans} />
            )}
            {view === "code" && <CodeView />}
            {view === "map" && <ShapeMap />}
          </div>
        )}
      </div>
    </ShapeProvider>
  );
}
