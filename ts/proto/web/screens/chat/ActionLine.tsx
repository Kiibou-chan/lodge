import { Zap } from "lucide-preact";
import { Link } from "wouter-preact";
import { answerProposal, checkAgain } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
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
  "project-rename": "Changes the name and the address.",
  "task-new": "The plan waits at its first step. Nothing is built before you move it on.",
  roadmap: "The parts go on the roadmap in Overview. No plan is created yet.",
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
  const check = () =>
    action.run(async () => {
      await checkAgain(project, "roadmap", item.id);
      onChanged();
    });
  if (item.state !== "asks")
    return (
      <p class="action-line" id={item.id}>
        <Zap size={14} aria-hidden="true" />
        <span>
          {item.operation === "project-rename"
            ? `Rename the project to “${item.value}”`
            : item.title}{" "}
          <span class="meta">· {OUTCOME[item.state]}</span>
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
      <div class="action-text">
        <strong>{item.title}</strong>
        <p>{item.text}</p>
        <p class="meta">
          {EFFECT[item.operation]}
          {item.waiting > 0 &&
            ` ${count(item.waiting, "open point")} ${item.waiting === 1 ? "is asked when its part is" : "are asked when their parts are"} planned.`}
        </p>
        {item.changed > 0 && (
          <p class="meta">
            <span class="tag">Changed since the check</span> {count(item.changed, "change")} to its
            parts
          </p>
        )}
        {item.running && <p class="meta">Answer after the session has finished.</p>}
        {item.blocked && !item.running && (
          <p class="meta">Answer the open points first: the answers may change the parts.</p>
        )}
      </div>
      {!item.running && !item.blocked && (
        <span class="button-row">
          {item.changed > 0 && (
            <Button disabled={action.pending} onClick={() => void check()}>
              Check again
            </Button>
          )}
          <Button variant="primary" disabled={action.pending} onClick={() => void answer(true)}>
            {ACCEPT[item.operation]}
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
