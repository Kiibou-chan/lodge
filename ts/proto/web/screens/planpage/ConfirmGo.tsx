import { confirmGo } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  readonly project: string;
  // The proposal the session accepted on its own.
  readonly proposal: string;
  readonly onChanged: () => void;
}
// Her confirmation of a go the session gave. It changes no approval, and a later revision of the
// stage needs a new one.
export function ConfirmGo({ project, proposal, onChanged }: Props) {
  const action = useAction("Your confirmation was not saved");
  return (
    <>
      <Button
        variant="primary"
        disabled={action.pending}
        onClick={() =>
          void action.run(async () => {
            await confirmGo(project, proposal);
            onChanged();
          })
        }
      >
        Confirm
      </Button>
      <Failure of={action} />
    </>
  );
}
