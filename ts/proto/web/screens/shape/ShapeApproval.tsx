import { Link } from "wouter-preact";
import { answerProposal } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { planningPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import type { Proposed } from "../chat/view.ts";
import { MUST_WORDS, TURN_RUNS } from "../run/words.ts";

interface Props {
  readonly project: string;
  readonly proposal: Proposed;
  // The plan whose shape it is.
  readonly of: string;
  readonly onChanged: () => void;
}
// The approval of the shape of the code in the page's head, given through the same operation as
// the approval in the plan page's box: "Approve", or a link to talk about it in the planning chat.
export function ShapeApproval({ project, proposal, of, onChanged }: Props) {
  const action = useAction("Your answer was not saved");
  const approve = () =>
    action.run(async () => {
      await answerProposal(project, proposal.id, true);
      onChanged();
    });
  return (
    <div class="shape-approval">
      {proposal.must && <span class="label gate-must">{MUST_WORDS[proposal.must]}</span>}
      <span>This shape of the code waits for your approval.</span>
      {proposal.running ? (
        <span class="meta">{TURN_RUNS}</span>
      ) : (
        <span class="button-row">
          <Button variant="primary" disabled={action.pending} onClick={() => void approve()}>
            Approve
          </Button>
          <Link class="btn btn-plain" href={`${planningPath(project, of)}#${proposal.id}`}>
            Talk about it in the chat
          </Link>
        </span>
      )}
      <Failure of={action} />
    </div>
  );
}
