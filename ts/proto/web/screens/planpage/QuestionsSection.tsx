import type { ChatEvent } from "../../api/chat.ts";
import type { ChatView } from "../chat/view.ts";
import { QuestionColumns } from "../questions/QuestionColumns.tsx";
import { TalkInstead } from "../talk/TalkInstead.tsx";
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
// The detail questions as two columns, hers and the session's, then what was decided, by her or
// by the session, as cards. What waits for her answer is in the box at the top of the page.
export function QuestionsSection({ chat, of, events, onChanged }: Props) {
  const { project, planning } = chat;
  const reasons = new Map(
    events.flatMap((event) =>
      event.kind === "call" && event.tool === "settle-point"
        ? [[event.point, event.reason] as const]
        : [],
    ),
  );
  const list = planning.questions(of);
  const cards = decidedCards(planning, of, list.questions, chat.points, reasons);
  return (
    <PlanSection id="plan-questions">
      {list.started && (
        <>
          <h3>Detail questions</h3>
          {list.stage === "sorting" && (
            <TalkInstead project={project} of={of} onChanged={onChanged} />
          )}
          <QuestionColumns project={project} planning={planning} of={of} onChanged={onChanged} />
        </>
      )}
      {cards.length > 0 ? (
        <>
          <h3>Decided</h3>
          <DecisionCards
            project={project}
            thread={of}
            planning={planning}
            cards={cards}
            onChanged={onChanged}
          />
        </>
      ) : (
        <p class="meta">
          Nothing is decided yet. Your answers and the session's decisions appear here.
        </p>
      )}
    </PlanSection>
  );
}
