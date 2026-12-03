import { useState } from "preact/hooks";
import type { Planning } from "../../../shared/plans.ts";
import { overturn } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { listed } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { overturnWords } from "../run/decisionWords.ts";
import type { DecidedCard } from "./decided.ts";

const touchWords = (rows: DecidedCard["touches"]) =>
  rows === null
    ? "Touches every row"
    : rows.length === 0
      ? "Touches no row"
      : `Touches ${rows.length === 1 ? "row" : "rows"} ${listed(rows.map(String))}`;

interface Props {
  readonly project: string;
  readonly planning: Planning;
  readonly cards: readonly DecidedCard[];
  readonly onChanged: () => void;
}
// What was decided in a plan as cards: the way taken beside the ways dropped with why, who
// decided, what it touches, and for the session's decisions "Overturn".
export function DecisionCards({ project, planning, cards, onChanged }: Props) {
  const [asked, setAsked] = useState<string | null>(null);
  const action = useAction("The decision was not overturned");
  const standing = new Map(planning.decisions.map((each) => [each.id, each]));
  return (
    <>
      <ul class="decision-cards">
        {cards.map((card) => {
          const decision = card.decision === null ? undefined : standing.get(card.decision);
          return (
            <li key={card.id} class="decision-card" data-by={card.by} id={`decided-${card.id}`}>
              {card.question !== null && <p class="decision-question">{card.question}</p>}
              <div class="decision-ways">
                <div class="decision-taken">
                  <p class="label">{card.by === "author" ? "Your answer" : "Taken"}</p>
                  <p class="decision-way">{card.taken.text}</p>
                  {card.taken.why !== "" && <p class="meta">{card.taken.why}</p>}
                </div>
                <div class="decision-dropped-ways">
                  <p class="label">Dropped</p>
                  {card.dropped.length === 0 ? (
                    <p class="meta">No other way was noted.</p>
                  ) : (
                    <ul>
                      {card.dropped.map((way) => (
                        <li key={way.text}>
                          <p>{way.text}</p>
                          {way.why !== "" && <p class="meta">{way.why}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <p class="meta decision-foot">
                <span>{card.by === "author" ? "Decided by you" : "Decided by the session"}</span>
                {card.level !== null && <span class="tag">{card.level}</span>}
                {card.by === "session" && <span>{touchWords(card.touches)}</span>}
                {decision && asked !== card.id && (
                  <Button variant="quiet" onClick={() => setAsked(card.id)}>
                    Overturn
                  </Button>
                )}
                <SayAbout
                  about={{
                    key: `decided-${card.id}`,
                    label: card.by === "author" ? "Your answer" : "Decision",
                    text: card.taken.text,
                    id: card.id,
                  }}
                />
              </p>
              {decision && asked === card.id && (
                <div class="decision-ask">
                  <p>{overturnWords(planning, decision)}</p>
                  <span class="button-row">
                    <Button
                      variant="primary"
                      disabled={action.pending}
                      onClick={() =>
                        void action.run(async () => {
                          await overturn(project, decision.id);
                          setAsked(null);
                          onChanged();
                        })
                      }
                    >
                      Overturn and plan again
                    </Button>
                    <Button disabled={action.pending} onClick={() => setAsked(null)}>
                      Keep it
                    </Button>
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Failure of={action} />
    </>
  );
}
