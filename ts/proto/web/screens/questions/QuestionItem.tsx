import { GripVertical } from "lucide-preact";
import type { Owner } from "../../../shared/areas.ts";
import type { Question } from "../../../shared/questions.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { OnPageLink } from "../../parts/OnPageLink.tsx";
import { usePointsInBox } from "../chat/pointsInBox.ts";

interface Props {
  readonly question: Question;
  // Whether the list waits for her to sort and confirm it, so that she can move the question.
  readonly sorting: boolean;
  readonly pending: boolean;
  readonly onMove: (to: Owner) => void;
  readonly onKeep: () => void;
  // Where set, the question can be dragged, and this starts the drag.
  readonly onDrag?: ((event: DragEvent) => void) | undefined;
}

// Where a question stands once the list is confirmed.
function stateWords(question: Question): string {
  if (question.by === "session")
    return question.decision === null ? "The session decides it next" : "Decided by the session";
  if (question.point === null) return "Asked of you next";
  return question.answered ? "Answered by you" : "Asked of you below";
}

// One detail question of a plan as a card: the question, the answer the session would pick with
// its reason, the other answers behind a fold, and what she can do with it.
export function QuestionItem(props: Props) {
  const { question, sorting, pending, onMove, onKeep, onDrag } = props;
  const mine = question.by === "author";
  const box = usePointsInBox();
  const waits = question.point !== null && !question.answered;
  const pick = question.ways[question.pick];
  const others = question.ways.filter((way) => way !== pick);
  return (
    <li
      class="question-item"
      data-by={question.by}
      id={question.id}
      draggable={onDrag !== undefined}
      onDragStart={onDrag}
    >
      <div class="question-top">
        {onDrag && <GripVertical class="question-grip" size={14} aria-hidden="true" />}
        <p class="question-text">{question.text}</p>
      </div>
      {question.moved && <p class="meta">Moved by you</p>}
      {pick && (
        <div class="question-pick">
          <span class="label">The session would pick</span>
          <p>{pick.text}</p>
          <p class="meta">{pick.why}</p>
        </div>
      )}
      {others.length > 0 && (
        <details class="question-others">
          <summary>{count(others.length, pick ? "other answer" : "answer")}</summary>
          <ul class="question-ways">
            {others.map((way) => (
              <li key={way.text}>
                <p>{way.text}</p>
                <p class="meta">{way.why}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      {sorting ? (
        <Button disabled={pending} onClick={() => onMove(mine ? "session" : "author")}>
          {mine ? "Leave it to the session" : "Make it mine"}
        </Button>
      ) : waits && box !== null ? (
        <p class="meta">
          <OnPageLink to={box}>Waits for your answer at the top of the page</OnPageLink>
        </p>
      ) : (
        <p class="meta">
          {stateWords(question)}
          {question.decision !== null && (
            <>
              {" "}
              · <a href={`#${question.decision}`}>Show the decision</a>
            </>
          )}
          {waits && (
            <>
              {" "}
              · <a href={`#${question.point}`}>Show the question</a>
            </>
          )}
        </p>
      )}
      {mine && question.answered && (
        <Button variant="quiet" disabled={pending} onClick={onKeep}>
          Keep my answer as a rule for code
        </Button>
      )}
    </li>
  );
}
