import { Link } from "wouter-preact";
import { respondInChat } from "../../api/chat.ts";
import { Failure } from "../../parts/Failure.tsx";
import { planningPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import type { ChatView, Point } from "../chat/view.ts";
import { type Choice, ChoiceCards } from "./ChoiceCards.tsx";

// The ways of a point as cards: what taking each means, and why the session recommends one.
const choicesOf = (point: Point): readonly Choice[] =>
  point.choices.map((text, at) => {
    const picked = text === point.recommended;
    const means = point.means[at] ?? "";
    return {
      text,
      picked,
      why: picked && point.why ? [means, point.why].filter(Boolean).join(" ") : means,
    };
  });

interface Props {
  readonly chat: ChatView;
  // The part or subpart whose plan this is.
  readonly of: string;
  readonly onChanged: () => void;
}
// The questions the session asked the author in the plan's chat that wait for her answer, each
// with its ways as cards to take with one press; nothing where none waits. Answered ones show as
// decided.
export function AuthorQuestions({ chat, of, onChanged }: Props) {
  const action = useAction("The answer was not sent");
  const asked = chat.points.filter((point) => !point.waits && point.state === "open");
  if (asked.length === 0) return null;
  return (
    <>
      <h3>Waiting for your answer</h3>
      <ul class="decision-cards">
        {asked.map((point) => (
          <li key={point.id} class="decision-card" data-by="author">
            <p class="decision-question">{point.text}</p>
            {point.choices.length > 0 && (
              <ChoiceCards
                choices={choicesOf(point)}
                pickedLabel="The session recommends"
                takesPicked
                pending={action.pending}
                take={{
                  label: "Take this",
                  run: (text) =>
                    void action.run(async () => {
                      await respondInChat(chat.project, [{ point: point.id, text }]);
                      onChanged();
                    }),
                }}
              />
            )}
            <p class="meta">
              <Link href={`${planningPath(chat.project, of)}#${point.id}`}>
                {point.choices.length > 0
                  ? "Answer in your own words in the planning chat"
                  : "Answer in the planning chat"}
              </Link>
            </p>
          </li>
        ))}
      </ul>
      <Failure of={action} />
    </>
  );
}
