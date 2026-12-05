import { acceptStep } from "../../api/builds.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  readonly project: string;
  readonly step: string;
  readonly run: string;
  readonly onChanged: () => void;
}

// The step waits for the author's look: she accepts it here, as on the roadmap.
export function LookAccept({ project, step, run, onChanged }: Props) {
  const action = useAction("The step was not accepted");
  return (
    <div class="build-look">
      <p class="meta">Nothing after this step starts until you accept it.</p>
      <div class="step-acts">
        <Button
          variant="primary"
          disabled={action.pending}
          onClick={() => void action.run(() => acceptStep(project, step, run).then(onChanged))}
        >
          Accept the step
        </Button>
      </div>
      <Failure of={action} />
    </div>
  );
}
