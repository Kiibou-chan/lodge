import { stepCounts } from "../../../../shared/shapeData.ts";
import { count } from "../../../parts/count.ts";
import { useShape } from "../context.ts";

// The plan's steps in one select: picking one shows only what it writes, here and on the map.
export function StepSelect() {
  const { plan, graph, step, setStep } = useShape();
  const { steps, none } = stepCounts(plan, graph);
  const all = graph.files.reduce((sum, file) => sum + file.names.length, 0);
  return (
    <label class="code-step">
      <span class="label">Step</span>
      <select value={step} onChange={(event) => setStep(event.currentTarget.value)}>
        <option value="all">All steps ({count(all, "name")})</option>
        {steps.map((each) => (
          <option key={each.id} value={each.id}>
            Step {each.number}: {each.name} ({count(each.count, "name")})
          </option>
        ))}
        {none > 0 && <option value="none">No step ({count(none, "name")})</option>}
      </select>
    </label>
  );
}
