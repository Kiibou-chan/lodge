import { Zap } from "lucide-preact";
import { Link } from "wouter-preact";
import { answerProposal } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { boardPath, taskPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { ContractCard } from "../run/ContractCard.tsx";
import { ShapeCard } from "../run/ShapeCard.tsx";
import { PlanLine } from "./PlanLine.tsx";
import type { ChatView, Proposed } from "./view.ts";

const OUTCOME = {
  asks: "Waiting for your answer",
  done: "Done",
  declined: "Not done",
  withdrawn: "Withdrawn by the session",
} as const;
// How a roadmap's proposal ended: her answer is to the roadmap, not to something being done.
const ROADMAP = { ...OUTCOME, done: "Accepted", declined: "Declined" } as const;

interface Props {
  readonly chat: ChatView;
  readonly item: Proposed;
  readonly onChanged: () => void;
  // Brings the roadmap beside the chat into view.
  readonly onRoadmap: () => void;
}
// An action with an effect that the session proposes: it happens on her yes, and not before.
// Once answered it is a quiet line that says how it ended. A roadmap is a quiet line from the
// start, since it stands beside the chat as it is now and takes her answer there. So is a
// proposal to rename the project from before names were suggested beside the chat: it never asks.
export function ActionLine(props: Props) {
  const { chat, item, onChanged, onRoadmap } = props;
  const { project } = chat;
  const action = useAction("The proposal was not answered");
  const answer = (accept: boolean) =>
    action.run(async () => {
      await answerProposal(project, item.id, accept);
      onChanged();
    });
  const { operation } = item;
  if (operation === "plan") return <PlanLine chat={chat} item={item} onChanged={onChanged} />;
  if (operation === "contract")
    return <ContractCard chat={chat} item={item} onChanged={onChanged} />;
  if (operation === "shape") return <ShapeCard chat={chat} item={item} onChanged={onChanged} />;
  if (item.state !== "asks" || operation !== "task-new")
    return (
      <p class="action-line" id={item.id}>
        <Zap size={14} aria-hidden="true" />
        <span>
          {operation === "project-rename" ? `Rename the project to “${item.value}”` : item.title}{" "}
          <span class="meta">
            {[
              ...(operation === "roadmap" ? [count(item.parts, "part")] : []),
              (operation === "roadmap" ? ROADMAP : OUTCOME)[item.state],
              ...(item.clean ? ["Check found nothing"] : []),
              ...(item.since > 0 ? [`${count(item.since, "change")} since the proposal`] : []),
            ]
              .map((each) => `· ${each}`)
              .join(" ")}
          </span>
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
        <p class="meta">
          The plan waits at its first step. Nothing is built before you move it on.
        </p>
        {item.running && <p class="meta">Answer after the session’s turn has finished.</p>}
      </div>
      {!item.running && (
        <span class="button-row">
          <Button variant="primary" disabled={action.pending} onClick={() => void answer(true)}>
            Create the plan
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
