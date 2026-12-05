import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { answerTalk } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { deckOf, type Question } from "./cards.ts";

type Asking = Question & { readonly id: string };

interface Props<T extends Asking> {
  readonly project: string;
  // The plan whose chat the talk is in.
  readonly of: string;
  // The questions of the talk, in the order they were asked, answered ones included.
  readonly questions: readonly T[];
  // The question as the page words it.
  readonly say?: (text: string) => ComponentChildren;
  // What stands under a card, beside its question.
  readonly under?: (question: T) => ComponentChildren;
  readonly onChanged: () => void;
}

// The questions a talk asks the author as cards, one at a time: the first unanswered one, with
// its ways as buttons and a field for her own words. An answer moves on to the next card.
export function AnswerCards<T extends Asking>(props: Props<T>) {
  const { project, of, questions, say = (text) => text, under, onChanged } = props;
  const [focus, setFocus] = useState<string | null>(null);
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const action = useAction("The answer was not sent");
  const deck = deckOf(
    questions.map((each) => (sent.has(each.id) ? { ...each, answered: true } : each)),
    focus,
  );
  const { current } = deck;
  if (current === null) return null;
  const original = questions.find((each) => each.key === current.key) ?? current;
  const answer = (given: { readonly way: number } | { readonly text: string }) =>
    action.run(async () => {
      await answerTalk(project, of, current.key, given);
      setSent(new Set([...sent, current.id]));
      onChanged();
    });
  return (
    <div class="talk-card answer-card" data-kind="question">
      {(deck.previous !== null || deck.next !== null) && (
        <p class="answer-nav">
          <Button
            variant="quiet"
            disabled={deck.previous === null}
            onClick={() => setFocus(deck.previous?.key ?? null)}
          >
            Previous question
          </Button>
          <span class="meta">{deck.label}</span>
          <Button
            variant="quiet"
            disabled={deck.next === null}
            onClick={() => setFocus(deck.next?.key ?? null)}
          >
            Next question
          </Button>
        </p>
      )}
      <p class="talk-card-text">{say(current.text)}</p>
      {current.ways === undefined ? (
        <p class="meta">Until you answer: {say(current.would)}</p>
      ) : (
        <ul class="answer-ways">
          {current.ways.map((way, index) => (
            <li key={way.text}>
              <Button disabled={action.pending} onClick={() => void answer({ way: index })}>
                {way.text}
              </Button>
              <span class="meta">{way.means}</span>
              {index === current.assumed && <span class="tag">Assumed until you answer</span>}
            </li>
          ))}
        </ul>
      )}
      <OwnAnswer key={current.key} pending={action.pending} onSend={(text) => answer({ text })} />
      <Failure of={action} />
      {under?.(original as T)}
    </div>
  );
}

interface OwnProps {
  readonly pending: boolean;
  readonly onSend: (text: string) => Promise<void>;
}
function OwnAnswer({ pending, onSend }: OwnProps) {
  const [text, setText] = useState("");
  return (
    <form
      class="text-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() !== "") void onSend(text.trim());
      }}
    >
      <label>
        <span class="label">Your own answer</span>
        <textarea
          rows={2}
          value={text}
          onInput={(event) => setText(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && text.trim() !== "")
              void onSend(text.trim());
          }}
        />
      </label>
      <Button type="submit" disabled={pending || text.trim() === ""}>
        Send answer
      </Button>
    </form>
  );
}
