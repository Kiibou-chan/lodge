import { Zap } from "lucide-preact";
import { Link } from "wouter-preact";
import { answerProposal } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { boardPath, taskPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import type { Proposed } from "./view.ts";

type Inline = Exclude<Proposed["operation"], "roadmap">;
const ACCEPT: Readonly<Record<Inline, string>> = {
  "project-rename": "Rename",
  "task-new": "Create the plan",
};
const OUTCOME = {
  asks: "Waiting for your answer",
  done: "Done",
  declined: "Not done",
  withdrawn: "Withdrawn by the session",
} as const;
// What pressing the accepting button does, beyond what the session wrote about its proposal.
const EFFECT: Readonly<Record<Inline, string>> = {
  "project-rename": "Changes the name and the address.",
  "task-new": "The plan waits at its first step. Nothing is built before you move it on.",
};

interface Props {
  readonly project: string;
  readonly item: Proposed;
  readonly onChanged: () => void;
  // Brings the roadmap beside the chat into view.
  readonly onRoadmap: () => void;
}
// An action with an effect that the session proposes: it happens on her yes, and not before.
// Once answered it is a quiet line that says how it ended. A roadmap is a quiet line from the
// start, since it stands beside the chat as it is now and takes her answer there.
export function ActionLine({ project, item, onChanged, onRoadmap }: Props) {
  const action = useAction("The proposal was not answered");
  const answer = (accept: boolean) =>
    action.run(async () => {
      await answerProposal(project, item.id, accept);
      onChanged();
    });
  const { operation } = item;
  if (item.state !== "asks" || operation === "roadmap")
    return (
      <p class="action-line" id={item.id}>
        <Zap size={14} aria-hidden="true" />
        <span>
          {operation === "project-rename" ? `Rename the project to “${item.value}”` : item.title}{" "}
          <span class="meta">· {OUTCOME[item.state]}</span>
        </span>
        {item.state === "asks" && <Button onClick={onRoadmap}>Show the roadmap</Button>}
        {item.made && (
          <Link class="btn btn-primary" href={taskPath(project, item.made)}>
            Open the plan
          </Link>
        )}
        {operation === "roadmap" && item.state === "done" && (
          <Link class="btn btn-primary" href={boardPath(project)}>
            Open the roadmap
          </Link>
        )}
      </p>
    );
  return (
    <div class="action-line" id={item.id} data-tone="start">
      <Zap size={14} aria-hidden="true" />
      <div class="action-text">
        <strong>{item.title}</strong>
        <p>{item.text}</p>
        <p class="meta">{EFFECT[operation]}</p>
        {item.running && <p class="meta">Answer after the session has finished.</p>}
      </div>
      {!item.running && (
        <span class="button-row">
          <Button variant="primary" disabled={action.pending} onClick={() => void answer(true)}>
            {ACCEPT[operation]}
          </Button>
          <Button disabled={action.pending} onClick={() => void answer(false)}>
            Not now
          </Button>
        </span>
      )}
      <Failure of={action} />
    </div>
  );
}
