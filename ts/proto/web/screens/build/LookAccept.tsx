import { acceptStep } from "../../api/builds.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  readonly project: string;
  readonly step: string;
  // Whether things of the build wait above it, so that it says what it is on a line of its own.
  readonly below: boolean;
  readonly onChanged: () => void;
}

// The step waits for the author's look: she accepts it here, as on the roadmap.
export function LookAccept({ project, step, below, onChanged }: Props) {
  const action = useAction("The step was not accepted");
  return (
    <div class="build-look">
      {below && <p class="label">The step waits for your look</p>}
      <p class="meta">Nothing after this step starts until you accept it.</p>
      <div class="step-acts">
        <Button
          variant="primary"
          disabled={action.pending}
          onClick={() => void action.run(() => acceptStep(project, step).then(onChanged))}
        >
          Accept the step
        </Button>
      </div>
      <Failure of={action} />
    </div>
  );
}
