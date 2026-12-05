import { Link } from "wouter-preact";
import { acceptStep } from "../../api/builds.ts";
import { answerProposal } from "../../api/chat.ts";
import type { Ask, Lane } from "../../api/lanes.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { chatPath, planningPath, planPagePath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  readonly lane: Lane;
  readonly ask: Ask;
  // Whether it still waits; an answered one has no buttons.
  readonly open: boolean;
  readonly onChanged: () => void;
}

// Where she answers a thing in full: its chat, or the plan's page.
function placeOf(lane: Lane, ask: Ask) {
  if (ask.kind === "look" || ask.kind === "asks")
    return lane.of === null
      ? null
      : { href: planPagePath(lane.project, lane.of), text: "Answer on the plan's page" };
  const chat = lane.of === null ? chatPath(lane.project) : planningPath(lane.project, lane.of);
  return {
    href: chat,
    text: ask.kind === "point" ? "Answer in the chat" : "Talk about it in the chat",
  };
}

// One thing that waits for the author, with the approval she can give from here.
export function AskRow({ lane, ask, open, onChanged }: Props) {
  const action = useAction(
    ask.kind === "look" ? "The step was not accepted" : "The approval was not saved",
  );
  const place = placeOf(lane, ask);
  const go = (run: () => Promise<unknown>) =>
    void action.run(async () => {
      await run();
      onChanged();
    });
  return (
    <li>
      <p>{ask.text}</p>
      {open ? (
        <div class="bar-acts">
          {ask.kind === "proposal" && (
            <Button
              variant="primary"
              disabled={action.pending}
              onClick={() => go(() => answerProposal(lane.project, ask.id, true))}
            >
              Approve
            </Button>
          )}
          {ask.kind === "look" && (
            <Button
              variant="primary"
              disabled={action.pending}
              onClick={() => go(() => acceptStep(lane.project, ask.step))}
            >
              Accept the step
            </Button>
          )}
          {place && <Link href={place.href}>{place.text}</Link>}
          <Failure of={action} />
        </div>
      ) : (
        <p class="meta">Answered.</p>
      )}
    </li>
  );
}
