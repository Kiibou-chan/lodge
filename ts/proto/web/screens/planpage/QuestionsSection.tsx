import type { ChatView } from "../chat/view.ts";
import { QuestionColumns } from "../questions/QuestionColumns.tsx";
import { AuthorQuestions } from "./AuthorQuestions.tsx";
import { DecisionCards } from "./DecisionCards.tsx";
import { decidedCards } from "./decided.ts";
import { PlanSection } from "./PlanSection.tsx";

interface Props {
  readonly chat: ChatView;
  // The part or subpart whose plan this is.
  readonly of: string;
  readonly onChanged: () => void;
}
// The detail questions as two columns, hers and the session's; what waits for her answer; then
// what was decided, by her or by the session, as cards.
export function QuestionsSection({ chat, of, onChanged }: Props) {
  const { project, planning } = chat;
  const cards = decidedCards(planning, of, planning.questions(of).questions, chat.points);
  return (
    <PlanSection id="plan-questions">
      <h3>Detail questions</h3>
      <QuestionColumns project={project} planning={planning} of={of} onChanged={onChanged} />
      <AuthorQuestions chat={chat} of={of} />
      <h3>Decided</h3>
      {cards.length > 0 ? (
        <DecisionCards project={project} planning={planning} cards={cards} onChanged={onChanged} />
      ) : (
        <p class="meta">
          Each answer of yours and each decision the session makes where it gives the go itself
          shows here.
        </p>
      )}
    </PlanSection>
  );
}
