import type { Owner } from "../../../shared/areas.ts";
import type { Question } from "../../../shared/questions.ts";
import { OnPageLink } from "../../parts/OnPageLink.tsx";
import { usePointsInBox } from "../chat/pointsInBox.ts";

interface Props {
  readonly question: Question;
  // The name of its area; null where the question stands under its area and its owner already.
  readonly area: string | null;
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

// One detail question of a plan: who decides it, the ways to answer it with the one the session
// would pick, and what she can do with it.
export function QuestionItem(props: Props) {
  const { question, area, sorting, pending, onMove, onKeep, onDrag } = props;
  const mine = question.by === "author";
  const box = usePointsInBox();
  const waits = question.point !== null && !question.answered;
  return (
    <li
      class="question-item"
      data-by={question.by}
      id={question.id}
      draggable={onDrag !== undefined}
      onDragStart={onDrag}
    >
      {(area !== null || question.moved) && (
        <p class="question-head">
          {area !== null && <span class="question-area">{area}</span>}
          {area !== null && (
            <span class="question-who">{mine ? "You decide" : "The session decides"}</span>
          )}
          {question.moved && <span class="meta">Moved by you</span>}
        </p>
      )}
      <p class="question-text">{question.text}</p>
      <ol class="question-ways">
        {question.ways.map((way, index) => (
          <li key={way.text} data-pick={index === question.pick ? "" : undefined}>
            <span>{way.text}</span>
            {index === question.pick && (
              <span class="question-pick">The session would pick this</span>
            )}
            <span class="meta option-what">{way.why}</span>
          </li>
        ))}
      </ol>
      {sorting ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => onMove(mine ? "session" : "author")}
        >
          {mine ? "Leave it to the session" : "Make it mine"}
        </button>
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
        <button type="button" class="quiet" disabled={pending} onClick={onKeep}>
          Keep my answer as a rule for code
        </button>
      )}
    </li>
  );
}
