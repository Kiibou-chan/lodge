import { OTHER_AREA, type Owner } from "../../../shared/areas.ts";
import type { Planning } from "../../../shared/plans.ts";
import { sortedQuestions } from "../../../shared/questions.ts";
import { confirmQuestions, keepAnswerAsRule, sortQuestion } from "../../api/chat.ts";
import { readSettings } from "../../api/settings.ts";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { QuestionItem } from "./QuestionItem.tsx";

interface Props {
  readonly project: string;
  readonly planning: Planning;
  // The part or subpart whose plan the questions are of.
  readonly of: string;
  readonly onChanged: () => void;
}

const STAGE_WORDS = {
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
  const settings = useLoad(() => readSettings({ project }), [project], "Your areas did not load");
  const action = useAction("The list of questions was not changed");
  const areas = settings.data?.areas ?? [];
  const owner = (area: string): Owner =>
    areas.find((each) => each.id === area)?.owner ??
    areas.find((each) => each.id === OTHER_AREA)?.owner ??
    "author";
  const list = planning.questions(of, owner);
  if (!list.started) return null;
  const questions = sortedQuestions(
    list.questions,
    areas.map((each) => each.id),
  );
  const nameOf = (area: string) => areas.find((each) => each.id === area)?.name ?? "Fits no area";
  const sorting = list.stage === "sorting";
  const act = (what: () => Promise<unknown>) =>
    void action.run(async () => {
      await what();
      onChanged();
    });
  const hers = questions.filter((each) => each.by === "author").map((each) => each.id);
  const sessions = questions.filter((each) => each.by === "session").map((each) => each.id);
  return (
    <section class="question-list" data-stage={list.stage}>
      <h2>
        Detail questions <span class="count">{questions.length}</span>
      </h2>
      <p class="meta">
        {STAGE_WORDS[list.stage]} {sorting && `${count(hers.length, "question")} for you.`}
      </p>
      <Failure of={settings} />
      <ol>
        {questions.map((question) => (
          <QuestionItem
            key={question.id}
            question={question}
            area={nameOf(question.area)}
            sorting={sorting}
            pending={action.pending || !settings.data}
            onMove={(to) => act(() => sortQuestion(project, of, question.id, to))}
            onKeep={() => act(() => keepAnswerAsRule(project, question.id))}
          />
        ))}
      </ol>
      {sorting && (
        <button
          type="button"
          class="primary"
          disabled={action.pending || !settings.data}
          onClick={() => act(() => confirmQuestions(project, of, hers, sessions))}
        >
          Confirm the list
        </button>
      )}
      <Failure of={action} />
    </section>
  );
}
