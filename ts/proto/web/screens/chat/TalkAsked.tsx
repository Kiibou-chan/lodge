import { CircleHelp } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { stamp } from "../../parts/stamp.ts";
import type { TalkLine } from "./talkLines.ts";

interface Props {
  readonly line: Extract<TalkLine, { what: "asked" }>;
  readonly label: string;
  readonly say: (text: string) => ComponentChildren;
}
// The questions a talk asks the author, in the look of a question in the chat: each one line
// that opens to what holds until she answers.
export function TalkAsked({ line, label, say }: Props) {
  return (
    <div class="check-line talk-asked" data-tone="question" title={stamp(line.at)}>
      <p class="check-head">
        <CircleHelp size={14} aria-hidden="true" />
        <span>{label}</span>
      </p>
      <ul class="check-runs">
        {line.questions.map((each) => (
          <li key={each.id} id={`asked-${each.id}`}>
            <details>
              <summary>
                {say(each.text)}
                {each.again && <span class="meta"> · Changed</span>}
              </summary>
              <p class="meta">Until you answer: {say(each.would)}</p>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
