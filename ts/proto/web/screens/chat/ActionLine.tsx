import { Zap } from "lucide-preact";
import { answerProposal } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { useAction } from "../../parts/useAction.ts";
import type { Proposed } from "./view.ts";

const ACCEPT: Readonly<Record<Proposed["operation"], string>> = {
  "project-rename": "Rename",
  "task-new": "Create the plan",
};
const OUTCOME = { done: "Done", declined: "Not done" } as const;

interface Props {
  readonly project: string;
  readonly item: Proposed;
  readonly onChanged: () => void;
}
// An action with an effect that the session proposes: it happens on her yes, and not before.
// Once answered it is a quiet line that says how it ended.
export function ActionLine({ project, item, onChanged }: Props) {
  const action = useAction("The proposal was not answered");
  const answer = (accept: boolean) =>
    action.run(async () => {
      await answerProposal(project, item.id, accept);
      onChanged();
    });
  if (item.state !== "asks")
    return (
      <p class="action-line" id={item.id}>
        <Zap size={14} aria-hidden="true" />
        <span>
          {item.title} <span class="meta">· {OUTCOME[item.state]}</span>
        </span>
        {item.made && <Ref project={project} id={item.made} />}
      </p>
    );
  return (
    <div class="action-line" id={item.id} data-tone="start">
      <Zap size={14} aria-hidden="true" />
      <p>
        <strong>{item.title}</strong> <span class="meta">{item.text}</span>
      </p>
      <span class="button-row">
        <Button variant="primary" disabled={action.pending} onClick={() => void answer(true)}>
          {ACCEPT[item.operation]}
        </Button>
        <Button disabled={action.pending} onClick={() => void answer(false)}>
          Not now
        </Button>
      </span>
      <Failure of={action} />
    </div>
  );
}
