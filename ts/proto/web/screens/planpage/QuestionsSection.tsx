import type { ChatView } from "../chat/view.ts";
import { Decisions } from "../run/Decisions.tsx";
import { AuthorQuestions } from "./AuthorQuestions.tsx";
import { PlanSection } from "./PlanSection.tsx";

interface Props {
  readonly chat: ChatView;
  // The part or subpart whose plan this is.
  readonly of: string;
  readonly onChanged: () => void;
}
// What was decided in the plan and by whom: the questions asked of the author, then the
// decisions the session made itself, each with why, the ways it did not take, and "Overturn".
export function QuestionsSection({ chat, of, onChanged }: Props) {
  const { project, planning } = chat;
  const decided = planning.decisions.some((each) => each.of === of && !each.overturned);
  return (
    <PlanSection id="plan-questions">
      <AuthorQuestions chat={chat} of={of} />
      <h3>Decided by the session</h3>
      {decided ? (
        <Decisions project={project} planning={planning} of={of} onChanged={onChanged} />
      ) : (
        <p class="meta">
          The session notes here each decision it makes where it gives the go itself.
        </p>
      )}
    </PlanSection>
  );
}
