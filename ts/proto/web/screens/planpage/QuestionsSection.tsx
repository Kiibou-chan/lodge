import type { ChatEvent } from "../../api/chat.ts";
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
  readonly events: readonly ChatEvent[];
  readonly onChanged: () => void;
}
// The detail questions as two columns, hers and the session's; what waits for her answer; then
// what was decided, by her or by the session, as cards.
export function QuestionsSection({ chat, of, events, onChanged }: Props) {
  const { project, planning } = chat;
  const reasons = new Map(
    events.flatMap((event) =>
      event.kind === "call" && event.tool === "settle-point"
        ? [[event.point, event.reason] as const]
        : [],
    ),
  );
  const cards = decidedCards(planning, of, planning.questions(of).questions, chat.points, reasons);
  return (
    <PlanSection id="plan-questions">
      <h3>Detail questions</h3>
      <QuestionColumns project={project} planning={planning} of={of} onChanged={onChanged} />
      <AuthorQuestions chat={chat} of={of} onChanged={onChanged} />
      <h3>Decided</h3>
      {cards.length > 0 ? (
        <DecisionCards
          project={project}
          thread={of}
          planning={planning}
          cards={cards}
          onChanged={onChanged}
        />
      ) : (
        <p class="meta">
          Each answer of yours and each decision the session makes where it gives the go itself
          shows here.
        </p>
      )}
    </PlanSection>
  );
}
