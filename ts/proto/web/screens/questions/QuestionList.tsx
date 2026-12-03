import type { Planning } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { QuestionItem } from "./QuestionItem.tsx";
import { useQuestions } from "./useQuestions.ts";

interface Props {
  readonly project: string;
  readonly planning: Planning;
  // The part or subpart whose plan the questions are of.
  readonly of: string;
  readonly onChanged: () => void;
}

export const STAGE_WORDS = {
  listing: "The session is listing the questions of how this is built.",
  sorting:
    "Move any question you want to decide, or want the session to decide, then confirm the list. The session waits for it.",
  deciding: "The session asks your questions and decides its own.",
  asking: "Your questions are asked below and wait for your answers.",
  done: "Each question is answered or decided.",
} as const;

// The detail questions of a plan, sorted by her areas: who decides each, the ways to answer it
// and the session's pick, and while the list waits for her, moving a question and confirming.
export function QuestionList({ project, planning, of, onChanged }: Props) {
  const asked = useQuestions(project, planning, of, onChanged);
  const { list, questions } = asked;
  if (!list.started) return null;
  const sorting = list.stage === "sorting";
  return (
    <section class="question-list" data-stage={list.stage}>
      <h2>
        Detail questions <span class="count">{questions.length}</span>
      </h2>
      <p class="meta">
        {STAGE_WORDS[list.stage]} {sorting && `${count(asked.hers.length, "question")} for you.`}
      </p>
      <Failure of={asked.settings} />
      <ol>
        {questions.map((question) => (
          <QuestionItem
            key={question.id}
            question={question}
            area={asked.nameOf(question.area)}
            sorting={sorting}
            pending={asked.pending}
            onMove={(to) => asked.move(question.id, to)}
            onKeep={() => asked.keep(question.id)}
          />
        ))}
      </ol>
      {sorting && (
        <button type="button" class="primary" disabled={asked.pending} onClick={asked.confirm}>
          Confirm the list
        </button>
      )}
      <Failure of={asked.action} />
    </section>
  );
}
