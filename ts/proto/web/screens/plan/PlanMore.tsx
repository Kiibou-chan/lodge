import { useState } from "preact/hooks";
import type { Plan } from "../../../shared/plans.ts";
import { type Building, mergeAgain } from "../../api/builds.ts";
import { Button } from "../../parts/Button.tsx";
import { listed } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { EarlierRuns } from "../takeback/EarlierRuns.tsx";
import { MoreMenu, type Taken } from "../takeback/MoreMenu.tsx";

interface Props {
  readonly project: string;
  readonly plan: Plan;
  readonly building: Building | null;
  readonly onChanged: () => void;
  // Changes when something of the plan was taken back, so that the earlier runs read again.
  readonly turn: number;
}

// What the person can take back of a plan as a whole, a merge of its part that stopped, and the
// earlier runs kept of it.
export function PlanMore({ project, plan, building, onChanged, turn }: Props) {
  const action = useAction("The merge was not tried again");
  // Counts what this menu took back, so that the earlier runs read again.
  const [own, setOwn] = useState(0);
  const changed = () => {
    setOwn((n) => n + 1);
    onChanged();
  };
  const things: Taken[] = [
    { what: { kind: "planning", of: plan.of }, name: "the whole planning" },
    ...(plan.contract.lines.length > 0
      ? [{ what: { kind: "contract", of: plan.of } as const, name: "the contract" }]
      : []),
    ...(plan.steps.length > 0
      ? [{ what: { kind: "plan", of: plan.of } as const, name: "the steps" }]
      : []),
    ...(plan.shape.state !== "none"
      ? [{ what: { kind: "shape", of: plan.of } as const, name: "the shape of the code" }]
      : []),
  ];
  const stopped =
    plan.parent === null ? building?.merges.find((each) => each.part === plan.of) : undefined;
  return (
    <>
      <p class="plan-more">
        <MoreMenu project={project} things={things} onChanged={changed} />
      </p>
      {stopped && (
        <div class="plan-merge" role="status">
          <p data-tone="question">
            {stopped.outcome === "refused"
              ? "The part was not merged: the merge did not start."
              : `The part was not merged: ${stopped.files.length > 0 ? listed(stopped.files) : "its files"} changed in the folder's branch as well.`}
          </p>
          <p class="meta">{stopped.text}</p>
          {stopped.agent && (
            <p class="meta">The merging agent could not resolve it: {stopped.agent.text}</p>
          )}
          <Button
            disabled={action.pending}
            onClick={() =>
              void action.run(async () => {
                await mergeAgain(project, plan.of);
                onChanged();
              })
            }
          >
            Try the merge again
          </Button>
          <Failure of={action} />
        </div>
      )}
      <EarlierRuns project={project} plan={plan.of} onChanged={onChanged} turn={`${turn} ${own}`} />
    </>
  );
}
