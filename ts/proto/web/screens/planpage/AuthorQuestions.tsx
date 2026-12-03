import { Link } from "wouter-preact";
import { planningPath } from "../../parts/taskPaths.ts";
import type { ChatView, Point } from "../chat/view.ts";

// How a question stands, and who decided it: she did by her answer, and the session settles a
// point that no answer of hers settles.
const standsOf = (point: Point) =>
  point.state === "open"
    ? "Waits for your answer"
    : point.answer !== null
      ? "Decided by you"
      : "Settled by the session";

interface Props {
  readonly chat: ChatView;
  // The part or subpart whose plan this is.
  readonly of: string;
}
// The questions the session asked the author in the plan's chat, each with how it stands and her
// answer; nothing where it asked none.
export function AuthorQuestions({ chat, of }: Props) {
  const asked = chat.points.filter((point) => !point.waits);
  if (asked.length === 0) return null;
  return (
    <>
      <h3>Asked of you</h3>
      <ul class="plan-decisions">
        {asked.map((point) => (
          <li key={point.id} data-state={point.state}>
            <p>{point.text}</p>
            {point.answer !== null && <p class="meta">Your answer: {point.answer}</p>}
            <p class="meta">
              {standsOf(point)}
              {point.state === "open" && (
                <>
                  {" · "}
                  <Link href={`${planningPath(chat.project, of)}#${point.id}`}>
                    Answer in the planning chat
                  </Link>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
