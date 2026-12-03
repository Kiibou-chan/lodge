import { stepCounts } from "../../../shared/shapeData.ts";
import { count } from "../../parts/count.ts";
import { type StepPick, useShape } from "./context.ts";

// The plan's steps, one per line with how many names each writes; picking one shows only what it
// writes in the list and colours it in the other views.
export function StepFilter() {
  const { plan, graph, step, setStep } = useShape();
  const { steps, none } = stepCounts(plan, graph);
  const all = graph.files.reduce((sum, file) => sum + file.names.length, 0);
  const option = (value: StepPick, label: string, names: number, number?: number) => (
    <li key={value}>
      <button
        type="button"
        class="shape-step"
        aria-pressed={step === value}
        onClick={() => setStep(step === value ? "all" : value)}
      >
        {number !== undefined && <span class="shape-step-number">{number}</span>}
        <span>{label}</span>
        <span class="meta">{count(names, "name")}</span>
      </button>
    </li>
  );
  return (
    <ol class="shape-steps" aria-label="Steps">
      {option("all", "All steps", all)}
      {steps.map((each) => option(each.id, each.name, each.count, each.number))}
      {none > 0 && option("none", "No step writes it", none)}
    </ol>
  );
}
