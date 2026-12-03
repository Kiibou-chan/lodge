import { Link } from "wouter-preact";
import { planningPath } from "../../parts/taskPaths.ts";
import type { ChatView } from "../chat/view.ts";

interface Props {
  readonly chat: ChatView;
  // The part or subpart whose plan this is.
  readonly of: string;
}
// The questions the session asked the author in the plan's chat that wait for her answer;
// nothing where none waits. Answered ones show as decided.
export function AuthorQuestions({ chat, of }: Props) {
  const asked = chat.points.filter((point) => !point.waits && point.state === "open");
  if (asked.length === 0) return null;
  return (
    <>
      <h3>Waiting for your answer</h3>
      <ul class="plan-decisions">
        {asked.map((point) => (
          <li key={point.id} data-state={point.state}>
            <p>{point.text}</p>
            <p class="meta">
              <Link href={`${planningPath(chat.project, of)}#${point.id}`}>
                Answer in the planning chat
              </Link>
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
