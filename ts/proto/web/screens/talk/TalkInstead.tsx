import { dropQuestions } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  readonly project: string;
  readonly of: string;
  readonly onChanged: () => void;
}
// The way out of an unconfirmed list of detail questions: the session takes each question up in
// the talk of the task it belongs to.
export function TalkInstead({ project, of, onChanged }: Props) {
  const action = useAction("The list of detail questions was not dismissed. Try again.");
  return (
    <div class="talk-instead">
      <p class="meta">
        Dismiss this list, and the session talks each question through before the task it belongs
        to. It asks you only the questions that are yours.
      </p>
      <Button
        disabled={action.pending}
        onClick={() =>
          void action.run(async () => {
            await dropQuestions(project, of);
            onChanged();
          })
        }
      >
        Dismiss the list and talk it through
      </Button>
      <Failure of={action} />
    </div>
  );
}
