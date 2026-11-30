import { Zap } from "lucide-preact";
import { answerProposal, type Proposed } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { useAction } from "../../parts/useAction.ts";

const ACCEPT: Readonly<Record<Proposed["act"], string>> = {
  rename: "Rename",
  plan: "Create the plan",
};
const OUTCOME = { done: "Done", declined: "Not done" } as const;

interface Props {
  readonly project: string;
  readonly item: Proposed;
  readonly onChanged: () => void;
}
// An action with an effect that the session proposes: it happens on her yes, and not before.
export function ActionCard({ project, item, onChanged }: Props) {
  const action = useAction("The proposal was not answered");
  const answer = (accept: boolean) =>
    action.run(async () => {
      await answerProposal(project, item.id, accept);
      onChanged();
    });
  return (
    <div class="action-card" data-tone={item.state === "asks" ? "start" : undefined}>
      <p class="card-head">
        <span class="kind" data-tone={item.state === "asks" ? "start" : undefined}>
          <Zap size={14} aria-hidden="true" />
          {item.state === "asks" ? "Waiting for your answer" : OUTCOME[item.state]}
        </span>
      </p>
      <p class="card-title">{item.title}</p>
      <p>{item.text}</p>
      {item.state === "asks" && (
        <div class="button-row">
          <Button variant="primary" disabled={action.pending} onClick={() => void answer(true)}>
            {ACCEPT[item.act]}
          </Button>
          <Button disabled={action.pending} onClick={() => void answer(false)}>
            Not now
          </Button>
        </div>
      )}
      {item.made && (
        <p>
          <Ref project={project} id={item.made} />
        </p>
      )}
      <Failure of={action} />
    </div>
  );
}
