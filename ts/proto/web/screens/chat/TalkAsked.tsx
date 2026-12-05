import { CircleHelp } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { isOpen } from "../../../shared/askedBook.ts";
import { stamp } from "../../parts/stamp.ts";
import { AnswerCards } from "../talk/AnswerCards.tsx";
import type { TalkLine } from "./talkLines.ts";

interface Props {
  readonly project: string;
  readonly line: Extract<TalkLine, { what: "asked" }>;
  readonly label: string;
  readonly say: (text: string) => ComponentChildren;
  readonly onChanged: () => void;
}
// The questions a talk asks the author, in the look of a question in the chat: each as a line
// that opens to what holds or what she answered. The cards for the unanswered ones of the whole
// talk stand in the last such line of the talk.
export function TalkAsked({ project, line, label, say, onChanged }: Props) {
  const questions = line.questions.filter((each) => !each.withdrawn);
  const lined = line.deck ? questions.filter((each) => !isOpen(each)) : questions;
  const first = line.deck ? line.talkQuestions().find((each) => isOpen(each)) : undefined;
  return (
    <div class="check-line talk-asked" data-tone="question" title={stamp(line.at)}>
      <p class="check-head">
        <CircleHelp size={14} aria-hidden="true" />
        <span>{label}</span>
      </p>
      {lined.length > 0 && (
        <ul class="check-runs">
          {lined.map((each) => (
            <li key={each.id} id={`asked-${each.id}`}>
              <details>
                <summary>
                  {say(each.text)}
                  {each.again && <span class="meta"> · Changed</span>}
                </summary>
                <p class="meta">
                  {each.reply !== null
                    ? `Your answer: ${each.reply.text}`
                    : each.answered
                      ? "Settled with your answer"
                      : `Until you answer: ${each.would}`}
                </p>
              </details>
            </li>
          ))}
        </ul>
      )}
      {line.deck && (
        <div id={first === undefined ? undefined : `asked-${first.id}`}>
          <AnswerCards
            project={project}
            of={line.of}
            questions={line.talkQuestions()}
            say={say}
            onChanged={onChanged}
          />
        </div>
      )}
    </div>
  );
}
