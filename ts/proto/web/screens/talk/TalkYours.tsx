import { isOpen } from "../../../shared/askedBook.ts";
import type { Talk } from "../../../shared/talk.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { count } from "../../parts/count.ts";
import { AnswerCards } from "./AnswerCards.tsx";

interface Props {
  readonly talk: Talk;
  readonly project: string;
  readonly of: string;
  readonly onChanged: () => void;
}
// What a talk leaves to the author: its questions, each with what hangs on it, and what the
// sessions assumed that is hers to overturn. Each card can be pointed at from the chat box.
export function TalkYours({ talk, project, of, onChanged }: Props) {
  const open = talk.asked.filter(isOpen);
  const assumed = talk.settled.filter((each) => each.assumption && each.assumes === null);
  const replied = talk.asked.filter((each) => each.reply !== null && !each.answered);
  if (open.length === 0 && assumed.length === 0 && replied.length === 0)
    return talk.started ? <p class="meta">This talk has no questions for you.</p> : null;
  return (
    <>
      {open.length > 0 && (
        <>
          <h3>
            Questions for you <span class="count">{open.length}</span>
          </h3>
          <AnswerCards
            project={project}
            of={of}
            questions={talk.asked}
            onChanged={onChanged}
            under={(asked) => {
              const hangs = talk.settled.filter((each) => each.assumes === asked.key);
              return (
                <>
                  {hangs.length > 0 && (
                    <details class="talk-hangs">
                      <summary>
                        {count(hangs.length, "settled thing")}{" "}
                        {hangs.length === 1 ? "assumes" : "assume"} the answer
                      </summary>
                      <ul>
                        {hangs.map((each) => (
                          <li key={each.id}>
                            <strong>{each.thing}:</strong> {each.text}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <p class="talk-card-foot">
                    <span class="tag">{asked.area}</span>
                    <SayAbout
                      about={{
                        key: `talk-${asked.id}`,
                        label: "Question from the talk",
                        text: asked.text,
                        id: asked.key,
                      }}
                    />
                  </p>
                </>
              );
            }}
          />
        </>
      )}
      {replied.length > 0 && (
        <ul class="talk-replied">
          {replied.map((each) => (
            <li key={each.id} class="meta">
              Your answer to “{each.text}”: {each.reply?.text}
            </li>
          ))}
        </ul>
      )}
      {assumed.length > 0 && (
        <>
          <h3>
            Assumed for you <span class="count">{assumed.length}</span>
          </h3>
          <ul class="talk-cards">
            {assumed.map((each) => (
              <li key={each.id} class="talk-card" data-kind="assumption">
                <p class="talk-card-thing">{each.thing}</p>
                <p>{each.text}</p>
                {each.insteadOf !== "" && <p class="meta">Way not taken: {each.insteadOf}</p>}
                <p class="talk-card-foot">
                  <span class="tag">{each.area}</span>
                  <SayAbout
                    about={{
                      key: `talk-${each.id}`,
                      label: "Assumption from the talk",
                      text: `${each.thing}: ${each.text}`,
                      id: each.key,
                    }}
                  />
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
