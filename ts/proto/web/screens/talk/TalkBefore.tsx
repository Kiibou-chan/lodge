import type { Talk } from "../../../shared/talk.ts";
import { count } from "../../parts/count.ts";
import { TASK_WORDS } from "./words.ts";

interface Props {
  readonly talks: readonly Talk[];
}
// What the talks of earlier rounds settled, folded: it stands as given in this round unless a
// talk settles it again. Nothing in a part's first round.
export function TalkBefore({ talks }: Props) {
  const all = talks.flatMap((talk) => talk.before);
  if (all.length === 0) return null;
  return (
    <details class="talk-before">
      <summary>
        Settled in earlier rounds: {count(all.length, "decision")}, which still hold in this round
        unless a talk settles them again
      </summary>
      {talks.map(
        (talk) =>
          talk.before.length > 0 && (
            <section key={talk.task}>
              <h4 class="label">{TASK_WORDS[talk.task]}</h4>
              <ul>
                {talk.before.map((each) => (
                  <li key={each.id}>
                    <strong>{each.thing}</strong> {each.text}
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
    </details>
  );
}
