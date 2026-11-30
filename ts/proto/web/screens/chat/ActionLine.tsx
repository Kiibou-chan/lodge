import { Zap } from "lucide-preact";
import { Link } from "wouter-preact";
import { answerProposal } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { boardPath, taskPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import type { Proposed } from "./view.ts";

const ACCEPT: Readonly<Record<Proposed["operation"], string>> = {
  "project-rename": "Rename",
  "task-new": "Create the plan",
  roadmap: "Set up the roadmap",
};
const OUTCOME = { done: "Done", declined: "Not done" } as const;
// What pressing the accepting button does, beyond what the session wrote about its proposal.
const EFFECT: Readonly<Record<Proposed["operation"], string>> = {
  "project-rename": "Changes the project's name and its address.",
  "task-new":
    "Creates a plan in this project. It waits at its first step, and nothing is built before you move it on.",
  roadmap:
    "Puts these parts on the roadmap in Overview. No plan is created yet: you start each part's plan from its row.",
};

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
        {item.made && (
          <Link class="btn btn-primary" href={taskPath(project, item.made)}>
            Open the plan
          </Link>
        )}
        {item.operation === "roadmap" && item.state === "done" && (
          <Link class="btn btn-primary" href={boardPath(project)}>
            Open the roadmap
          </Link>
        )}
      </p>
    );
  return (
    <div class="action-line" id={item.id} data-tone="start">
      <Zap size={14} aria-hidden="true" />
      <p>
        <strong>{item.title}</strong> <span class="meta">{item.text}</span>
        <br />
        <span class="meta">{EFFECT[item.operation]}</span>
      </p>
      {item.parts.length > 0 && (
        <ol class="proposed-parts">
          {item.parts.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ol>
      )}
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
