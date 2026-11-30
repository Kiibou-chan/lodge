import type { FlagItem, StartedItem, StartItem } from "../../../api/types.ts";
import { confirmStarted, dismissStart, launch, stopSession } from "../../../api/waiting.ts";
import { Button } from "../../../parts/Button.tsx";
import { BriefReader } from "../../../parts/brief/BriefReader.tsx";
import { Failure } from "../../../parts/Failure.tsx";
import { useAction } from "../../../parts/useAction.ts";
import { answered } from "../../../state/waiting.ts";

export function FlagAnswer({ item }: { readonly item: FlagItem }) {
  const action = useAction("The answer was not recorded");
  return (
    <div class="answer">
      {item.task && (
        <BriefReader
          project={item.project}
          task={item.task.id}
          label="Read the brief"
          action={action}
        />
      )}
      <Failure of={action} />
    </div>
  );
}

export function StartAnswer({ item }: { readonly item: StartItem }) {
  const action = useAction("The answer was not recorded");
  return (
    <div class="answer">
      {item.task && (
        <BriefReader
          project={item.project}
          task={item.task.id}
          label="Read the brief"
          action={action}
          then={(brief) => (
            <Button
              variant="primary"
              disabled={action.pending}
              onClick={() => void action.run(() => answered(launch(item, brief.seen)))}
            >
              Start the session
            </Button>
          )}
        />
      )}
      <Button
        variant="quiet"
        disabled={action.pending}
        onClick={() => void action.run(() => answered(dismissStart(item)))}
      >
        Dismiss
      </Button>
      <Failure of={action} />
    </div>
  );
}

export function StartedAnswer({ item }: { readonly item: StartedItem }) {
  const action = useAction("The answer was not recorded");
  return (
    <div class="answer">
      <div class="button-row">
        <Button
          variant="primary"
          disabled={action.pending}
          onClick={() => void action.run(() => answered(confirmStarted(item)))}
        >
          Keep it running
        </Button>
        <Button
          disabled={action.pending}
          onClick={() => void action.run(() => answered(stopSession(item)))}
        >
          Stop the session
        </Button>
      </div>
      <Failure of={action} />
    </div>
  );
}
