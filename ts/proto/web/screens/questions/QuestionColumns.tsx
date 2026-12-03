import { useState } from "preact/hooks";
import type { Owner } from "../../../shared/areas.ts";
import type { Planning } from "../../../shared/plans.ts";
import type { Question } from "../../../shared/questions.ts";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { QuestionItem } from "./QuestionItem.tsx";
import { STAGE_WORDS } from "./QuestionList.tsx";
import { useQuestions } from "./useQuestions.ts";

const COLUMNS: readonly { readonly by: Owner; readonly title: string; readonly none: string }[] = [
  { by: "author", title: "Yours", none: "No question is yours. Move one here to decide it." },
  {
    by: "session",
    title: "The session's",
    none: "The session decides no question. Move one here to leave it to the session.",
  },
];

// The questions of one column grouped by area, in the order of her areas.
function byArea(questions: readonly Question[]): readonly (readonly Question[])[] {
  const groups = new Map<string, Question[]>();
  for (const question of questions) {
    const group = groups.get(question.area);
    if (group) group.push(question);
    else groups.set(question.area, [question]);
  }
  return [...groups.values()];
}

interface Props {
  readonly project: string;
  readonly planning: Planning;
  // The part or subpart whose plan the questions are of.
  readonly of: string;
  readonly onChanged: () => void;
}
// The detail questions of a plan as two columns, hers and the session's, grouped by area inside
// each. While the list waits for her, a question moves across by its button or by dragging it,
// and she confirms the list.
export function QuestionColumns({ project, planning, of, onChanged }: Props) {
  const asked = useQuestions(project, planning, of, onChanged);
  const [over, setOver] = useState<Owner | null>(null);
  const { list, questions } = asked;
  if (!list.started)
    return <p class="meta">The session lists the detail questions first, in the planning chat.</p>;
  const sorting = list.stage === "sorting";
  const drop = (to: Owner) => (event: DragEvent) => {
    event.preventDefault();
    setOver(null);
    const id = event.dataTransfer?.getData("text/plain");
    const moved = questions.find((each) => each.id === id);
    if (moved && moved.by !== to) asked.move(moved.id, to);
  };
  return (
    <div class="question-columns" data-stage={list.stage}>
      <p class="meta">
        {STAGE_WORDS[list.stage]} {sorting && `${count(asked.hers.length, "question")} for you.`}
      </p>
      <Failure of={asked.settings} />
      <div class="question-columns-pair">
        {COLUMNS.map((column) => {
          const own = questions.filter((each) => each.by === column.by);
          return (
            <section
              key={column.by}
              class="question-column"
              data-by={column.by}
              data-over={over === column.by ? "" : undefined}
              aria-label={column.title}
              onDragOver={(event) => {
                if (!sorting) return;
                event.preventDefault();
                setOver(column.by);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={sorting ? drop(column.by) : undefined}
            >
              <h3>
                {column.title} <span class="count">{own.length}</span>
              </h3>
              {own.length === 0 && <p class="meta">{column.none}</p>}
              {byArea(own).map((group) => (
                <div key={group[0]?.area} class="question-area">
                  <h4>{asked.nameOf(group[0]?.area ?? "")}</h4>
                  <ol>
                    {group.map((question) => (
                      <QuestionItem
                        key={question.id}
                        question={question}
                        area={asked.nameOf(question.area)}
                        sorting={sorting}
                        pending={asked.pending}
                        onMove={(to) => asked.move(question.id, to)}
                        onKeep={() => asked.keep(question.id)}
                        onDrag={
                          sorting && !asked.pending
                            ? (event) => event.dataTransfer?.setData("text/plain", question.id)
                            : undefined
                        }
                      />
                    ))}
                  </ol>
                </div>
              ))}
            </section>
          );
        })}
      </div>
      {sorting && (
        <button type="button" class="primary" disabled={asked.pending} onClick={asked.confirm}>
          Confirm the list
        </button>
      )}
      <Failure of={asked.action} />
    </div>
  );
}
